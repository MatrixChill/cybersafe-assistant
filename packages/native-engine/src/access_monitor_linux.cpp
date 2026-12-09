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
  std::printf("{\"type\":\"ready\",\"marked\":%d,\"pid\":%d}\n", marked, getpid());
  if (marked == 0) return 4;

  const pid_t self = getpid();
  long long lost = 0, seen = 0, last_stats = now_ms();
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
            if (md->pid != self) {
              std::string path = read_link("/proc/self/fd/" + std::to_string(md->fd));
              std::string exe = read_link("/proc/" + std::to_string(md->pid) + "/exe");
              long long st = start_ticks(md->pid);
              ++seen;
              std::printf("{\"type\":\"open\",\"at\":%lld,\"pid\":%d,\"start\":%lld,\"exe\":\"%s\",\"path\":\"%s\"}\n",
                          now_ms(), static_cast<int>(md->pid), st, json_escape(exe).c_str(), json_escape(path).c_str());
            }
            close(md->fd);
          }
          md = FAN_EVENT_NEXT(md, len);
        }
      }
    }
    long long t = now_ms();
    if (t - last_stats >= 5000) {
      std::printf("{\"type\":\"stats\",\"at\":%lld,\"seen\":%lld,\"lost\":%lld}\n", t, seen, lost);
      last_stats = t;
    }
  }
  close(fd);
  return 0;
}
