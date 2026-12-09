// cybersafe-access-monitor (Linux): observa aberturas de ficheiros em diretórios
// de credenciais conhecidos, através do fanotify, em modo só de notificação.
//
// - Não lê o conteúdo de nenhum ficheiro: o descritor que o kernel entrega em cada
//   evento serve só para obter o caminho e é fechado de imediato.
// - Não bloqueia nem autoriza nada (FAN_CLASS_NOTIF, sem eventos de permissão).
// - Marca apenas os diretórios passados como argumento (FAN_EVENT_ON_CHILD), não o
//   sistema de ficheiros inteiro: o custo fica limitado a esses diretórios.
// - Requer CAP_SYS_ADMIN. Sem essa capacidade termina com {"type":"unavailable"}.
//
// Identidade de processos curtos: o mesmo grupo marca também FAN_OPEN_EXEC nos
// sistemas de ficheiros principais. A fila do fanotify é ordenada, por isso o exec
// de um processo chega antes das aberturas que ele faz. Guardamos numa cache
// limitada (só em memória, nunca enviada) o par PID+hora de arranque -> executável.
// Quando o processo já terminou e /proc/<pid>/exe desapareceu, a cache só é usada
// se a hora de arranque coincidir: um PID reutilizado nunca herda o executável de
// outro processo. Sem hora de arranque, o executável fica desconhecido.
//
// Saída: uma linha JSON por evento em stdout, mais {"type":"stats"} a cada 5 s com
// os eventos perdidos (FAN_Q_OVERFLOW) para o serviço marcar a cobertura como parcial.
#include <sys/fanotify.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <poll.h>
#include <unistd.h>
#include <limits.h>
#include <cerrno>
#include <csignal>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <ctime>
#include <string>
#include <unordered_map>
#include <deque>

static volatile sig_atomic_t g_stop = 0;
static void on_signal(int) { g_stop = 1; }

static long long now_ms() {
  timespec ts{};
  clock_gettime(CLOCK_REALTIME, &ts);
  return static_cast<long long>(ts.tv_sec) * 1000 + ts.tv_nsec / 1000000;
}

static std::string json_escape(const std::string& in) {
  std::string out;
  out.reserve(in.size() + 8);
  for (unsigned char c : in) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); out += b; }
        else out += static_cast<char>(c);
    }
  }
  return out;
}

static std::string read_link(const std::string& p) {
  char buf[PATH_MAX];
  ssize_t n = readlink(p.c_str(), buf, sizeof buf - 1);
  if (n <= 0) return {};
  buf[n] = 0;
  return buf;
}

// Hora de arranque do processo (campo 22 de /proc/<pid>/stat, em ticks desde o boot).
// Junto com o PID identifica o processo sem confusão quando o PID é reutilizado.
static long long start_ticks(int pid) {
  FILE* f = std::fopen(("/proc/" + std::to_string(pid) + "/stat").c_str(), "r");
  if (!f) return -1;
  char line[1024];
  size_t n = std::fread(line, 1, sizeof line - 1, f);
  std::fclose(f);
  line[n] = 0;
  const char* p = std::strrchr(line, ')');
  if (!p) return -1;
  int field = 2;
  for (++p; *p; ++p) {
    if (*p == ' ' && ++field == 22) return std::atoll(p + 1);
  }
  return -1;
}

struct ExecEntry { long long start; std::string exe; };
static const size_t kExecCacheMax = 4096;
static std::unordered_map<int, ExecEntry> g_exec;
static std::deque<int> g_exec_order;

// O carregador dinâmico (interpretador ELF) também é aberto com FAN_OPEN_EXEC, logo
// a seguir ao programa, no mesmo execve. Não é o programa: ignorá-lo evita que os
// processos dinâmicos apareçam todos como "ld-linux" (medido no ensaio Arch).
static bool is_elf_loader(const std::string& exe) {
  const size_t slash = exe.rfind('/');
  const std::string base = slash == std::string::npos ? exe : exe.substr(slash + 1);
  return base.rfind("ld-linux", 0) == 0 || base.rfind("ld-musl", 0) == 0 || base.rfind("ld.so", 0) == 0 || base.rfind("ld64.so", 0) == 0;
}

static void remember_exec(int pid, long long start, std::string exe) {
  if (start < 0 || exe.empty() || is_elf_loader(exe)) return;
  if (g_exec.find(pid) == g_exec.end()) {
    g_exec_order.push_back(pid);
    while (g_exec_order.size() > kExecCacheMax) { g_exec.erase(g_exec_order.front()); g_exec_order.pop_front(); }
  }
  g_exec[pid] = ExecEntry{start, std::move(exe)};
}

static std::string cached_exe(int pid, long long start) {
  if (start < 0) return {};
  auto it = g_exec.find(pid);
  if (it == g_exec.end() || it->second.start != start) return {};
  return it->second.exe;
}

int main(int argc, char** argv) {
  if (argc >= 2 && std::strcmp(argv[1], "--version") == 0) { std::puts("{\"type\":\"version\",\"version\":1}"); return 0; }
  if (argc < 2) { std::fputs("uso: cybersafe-access-monitor <diretório>...\n", stderr); return 2; }
  std::signal(SIGTERM, on_signal);
  std::signal(SIGINT, on_signal);
  std::setvbuf(stdout, nullptr, _IOLBF, 0);

  int fd = fanotify_init(FAN_CLASS_NOTIF | FAN_CLOEXEC | FAN_NONBLOCK, O_RDONLY | O_LARGEFILE | O_CLOEXEC);
  if (fd < 0) {
    std::printf("{\"type\":\"unavailable\",\"reason\":\"%s\"}\n", errno == EPERM ? "missing-cap-sys-admin" : json_escape(std::strerror(errno)).c_str());
    return 3;
  }
  int marked = 0;
  for (int i = 1; i < argc; ++i) {
    struct stat st{};
    if (stat(argv[i], &st) != 0 || !S_ISDIR(st.st_mode)) continue;
    if (fanotify_mark(fd, FAN_MARK_ADD, FAN_OPEN | FAN_EVENT_ON_CHILD, AT_FDCWD, argv[i]) == 0) {
      ++marked;
    } else {
      std::printf("{\"type\":\"mark-failed\",\"path\":\"%s\",\"error\":\"%s\"}\n", json_escape(argv[i]).c_str(), json_escape(std::strerror(errno)).c_str());
    }
  }
  // Exec tracking nos sistemas de ficheiros onde costumam estar executáveis. Uma
  // falha (kernel < 5.0, sistema de ficheiros sem suporte) não pára o monitor.
  int exec_marks = 0;
  for (const char* root : {"/", "/usr", "/home", "/opt", "/tmp"}) {
    if (fanotify_mark(fd, FAN_MARK_ADD | FAN_MARK_FILESYSTEM, FAN_OPEN_EXEC, AT_FDCWD, root) == 0) ++exec_marks;
  }
  std::printf("{\"type\":\"ready\",\"marked\":%d,\"execTracking\":%s,\"pid\":%d}\n", marked, exec_marks > 0 ? "true" : "false", getpid());
  if (marked == 0) return 4;

  const pid_t self = getpid();
  long long lost = 0, seen = 0, last_stats = now_ms();
  long long exe_live = 0, exe_cache = 0, exe_unknown = 0;
  alignas(fanotify_event_metadata) char buf[16384];
  pollfd pfd{fd, POLLIN, 0};
  while (!g_stop) {
    int r = poll(&pfd, 1, 1000);
    if (r < 0 && errno != EINTR) break;
    if (r > 0) {
      for (;;) {
        ssize_t len = read(fd, buf, sizeof buf);
        if (len <= 0) break;
        auto* md = reinterpret_cast<fanotify_event_metadata*>(buf);
        while (FAN_EVENT_OK(md, len)) {
          if (md->vers != FANOTIFY_METADATA_VERSION) { std::puts("{\"type\":\"unavailable\",\"reason\":\"metadata-version\"}"); return 5; }
          if (md->mask & FAN_Q_OVERFLOW) ++lost;
          if (md->fd >= 0) {
            if (md->pid != self && (md->mask & FAN_OPEN_EXEC) && !(md->mask & FAN_OPEN)) {
              // Exec: o descritor é o próprio executável. Não é emitido.
              remember_exec(md->pid, start_ticks(md->pid), read_link("/proc/self/fd/" + std::to_string(md->fd)));
            } else if (md->pid != self) {
              std::string path = read_link("/proc/self/fd/" + std::to_string(md->fd));
              std::string exe = read_link("/proc/" + std::to_string(md->pid) + "/exe");
              long long st = start_ticks(md->pid);
              const char* src = "live";
              if (exe.empty()) { exe = cached_exe(md->pid, st); src = exe.empty() ? "unknown" : "exec-cache"; }
              else remember_exec(md->pid, st, exe);
              if (src[0] == 'l') ++exe_live; else if (src[0] == 'e') ++exe_cache; else ++exe_unknown;
              ++seen;
              std::printf("{\"type\":\"open\",\"at\":%lld,\"pid\":%d,\"start\":%lld,\"exe\":\"%s\",\"exeSource\":\"%s\",\"path\":\"%s\"}\n",
                          now_ms(), static_cast<int>(md->pid), st, json_escape(exe).c_str(), src, json_escape(path).c_str());
            }
            close(md->fd);
          }
          md = FAN_EVENT_NEXT(md, len);
        }
      }
    }
    long long t = now_ms();
    if (t - last_stats >= 5000) {
      std::printf("{\"type\":\"stats\",\"at\":%lld,\"seen\":%lld,\"lost\":%lld,\"exeLive\":%lld,\"exeCache\":%lld,\"exeUnknown\":%lld,\"execCacheSize\":%zu}\n",
                  t, seen, lost, exe_live, exe_cache, exe_unknown, g_exec.size());
      last_stats = t;
    }
  }
  close(fd);
  return 0;
}
