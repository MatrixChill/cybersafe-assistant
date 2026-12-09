// cybersafe-access-monitor (Windows): observa aberturas de ficheiros de credenciais
// através do ETW (fornecedor Microsoft-Windows-Kernel-File, evento Create).
//
// - Não lê o conteúdo de nenhum ficheiro: recebe só o nome do ficheiro e o PID.
// - Não bloqueia nada: o ETW é só observação, depois de o sistema decidir o acesso.
// - Filtra no próprio processo pelos fragmentos de caminho passados como argumento,
//   para não enviar ao serviço todas as aberturas de ficheiros do sistema.
// - Uma sessão ETW em tempo real exige administrador ou o grupo
//   "Performance Log Users". Sem isso termina com {"type":"unavailable"}.
//
// Saída: uma linha JSON por evento em stdout, mais {"type":"stats"} a cada 5 s com
// os eventos perdidos pela sessão.
#define INITGUID
#include <windows.h>
#include <evntrace.h>
#include <evntcons.h>
#include <tdh.h>
#include <cstdio>
#include <cwctype>
#include <string>
#include <vector>
#include <atomic>

#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "tdh.lib")

// {EDD08927-9CC4-4E65-B970-C2560FB5C289}
static const GUID kKernelFile = {0xedd08927, 0x9cc4, 0x4e65, {0xb9, 0x70, 0xc2, 0x56, 0x0f, 0xb5, 0xc2, 0x89}};
static const ULONGLONG kKeywordCreate = 0x80;  // KERNEL_FILE_KEYWORD_CREATE
static const wchar_t* kSession = L"CyberSafeAccessMonitor";

static std::vector<std::wstring> g_fragments;
static std::atomic<long long> g_seen{0};
static DWORD g_self = 0;

static std::wstring lower(std::wstring s) { for (auto& c : s) c = static_cast<wchar_t>(std::towlower(c)); return s; }

static std::string utf8(const std::wstring& w) {
  if (w.empty()) return {};
  int n = WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
  std::string out(n, '\0');
  WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()), out.data(), n, nullptr, nullptr);
  return out;
}

static std::string json_escape(const std::string& in) {
  std::string out;
  for (unsigned char c : in) {
    if (c == '"') out += "\\\"";
    else if (c == '\\') out += "\\\\";
    else if (c < 0x20) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); out += b; }
    else out += static_cast<char>(c);
  }
  return out;
}

// Caminho da imagem e hora de criação: PID + hora de criação identificam o
// processo mesmo quando o PID é reutilizado.
static std::wstring process_image(DWORD pid, long long& created_ms) {
  created_ms = -1;
  HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (!h) return {};
  wchar_t buf[MAX_PATH * 2];
  DWORD size = static_cast<DWORD>(std::size(buf));
  std::wstring out;
  if (QueryFullProcessImageNameW(h, 0, buf, &size)) out.assign(buf, size);
  FILETIME c{}, e{}, k{}, u{};
  if (GetProcessTimes(h, &c, &e, &k, &u)) {
    ULARGE_INTEGER v{}; v.LowPart = c.dwLowDateTime; v.HighPart = c.dwHighDateTime;
    created_ms = static_cast<long long>((v.QuadPart - 116444736000000000ULL) / 10000ULL);
  }
  CloseHandle(h);
  return out;
}

static std::wstring file_name(PEVENT_RECORD ev) {
  PROPERTY_DATA_DESCRIPTOR d{};
  d.PropertyName = reinterpret_cast<ULONGLONG>(L"FileName");
  d.ArrayIndex = ULONG_MAX;
  ULONG size = 0;
  if (TdhGetPropertySize(ev, 0, nullptr, 1, &d, &size) != ERROR_SUCCESS || size == 0 || size > 65536) return {};
  std::vector<BYTE> buf(size);
  if (TdhGetProperty(ev, 0, nullptr, 1, &d, size, buf.data()) != ERROR_SUCCESS) return {};
  return std::wstring(reinterpret_cast<wchar_t*>(buf.data()), wcsnlen(reinterpret_cast<wchar_t*>(buf.data()), size / sizeof(wchar_t)));
}

static void WINAPI on_event(PEVENT_RECORD ev) {
  if (!IsEqualGUID(ev->EventHeader.ProviderId, kKernelFile) || ev->EventHeader.EventDescriptor.Id != 12) return;
  DWORD pid = ev->EventHeader.ProcessId;
  if (pid == g_self) return;
  std::wstring name = file_name(ev);
  if (name.empty()) return;
  std::wstring l = lower(name);
  bool hit = false;
  for (const auto& f : g_fragments) if (l.find(f) != std::wstring::npos) { hit = true; break; }
  if (!hit) return;
  ++g_seen;
  FILETIME ft{static_cast<DWORD>(ev->EventHeader.TimeStamp.LowPart), static_cast<DWORD>(ev->EventHeader.TimeStamp.HighPart)};
  ULARGE_INTEGER u{}; u.LowPart = ft.dwLowDateTime; u.HighPart = ft.dwHighDateTime;
  long long ms = static_cast<long long>((u.QuadPart - 116444736000000000ULL) / 10000ULL);
  long long created = -1;
  std::wstring image = process_image(pid, created);
  std::printf("{\"type\":\"open\",\"at\":%lld,\"pid\":%lu,\"start\":%lld,\"exe\":\"%s\",\"path\":\"%s\"}\n", ms, pid, created,
              json_escape(utf8(image)).c_str(), json_escape(utf8(name)).c_str());
}

static std::vector<BYTE> props_buffer() {
  std::vector<BYTE> buf(sizeof(EVENT_TRACE_PROPERTIES) + (wcslen(kSession) + 1) * sizeof(wchar_t) + 16, 0);
  auto* p = reinterpret_cast<EVENT_TRACE_PROPERTIES*>(buf.data());
  p->Wnode.BufferSize = static_cast<ULONG>(buf.size());
  p->Wnode.Flags = WNODE_FLAG_TRACED_GUID;
  p->Wnode.ClientContext = 1;  // QPC
  p->LogFileMode = EVENT_TRACE_REAL_TIME_MODE;
  p->BufferSize = 64;          // KB por buffer
  p->MinimumBuffers = 4;
  p->MaximumBuffers = 32;      // limite de memória da sessão (~2 MB)
  p->LoggerNameOffset = sizeof(EVENT_TRACE_PROPERTIES);
  return buf;
}

static TRACEHANDLE g_session = 0;
static BOOL WINAPI on_ctrl(DWORD) {
  auto buf = props_buffer();
  ControlTraceW(g_session, kSession, reinterpret_cast<EVENT_TRACE_PROPERTIES*>(buf.data()), EVENT_TRACE_CONTROL_STOP);
  return TRUE;
}

static DWORD WINAPI stats_thread(LPVOID) {
  for (;;) {
    Sleep(5000);
    auto buf = props_buffer();
    auto* p = reinterpret_cast<EVENT_TRACE_PROPERTIES*>(buf.data());
    if (ControlTraceW(g_session, kSession, p, EVENT_TRACE_CONTROL_QUERY) != ERROR_SUCCESS) return 0;
    FILETIME ft; GetSystemTimeAsFileTime(&ft);
    ULARGE_INTEGER u{}; u.LowPart = ft.dwLowDateTime; u.HighPart = ft.dwHighDateTime;
    std::printf("{\"type\":\"stats\",\"at\":%lld,\"seen\":%lld,\"lost\":%lu,\"buffersLost\":%lu}\n",
                static_cast<long long>((u.QuadPart - 116444736000000000ULL) / 10000ULL), g_seen.load(), p->EventsLost, p->RealTimeBuffersLost);
  }
}

int wmain(int argc, wchar_t** argv) {
  // Sem buffer: no CRT da Microsoft, _IOLBF é igual a buffer completo, por isso as linhas
  // ficavam retidas até 4 KB e perdiam-se se o processo fosse terminado (ensaio ETW na CI,
  // 9/12: 0 linhas recebidas). Cada printf passa a ser uma escrita, linha a linha.
  std::setvbuf(stdout, nullptr, _IONBF, 0);
  if (argc >= 2 && wcscmp(argv[1], L"--version") == 0) { std::puts("{\"type\":\"version\",\"version\":1}"); return 0; }
  if (argc < 2) { std::fputs("uso: cybersafe-access-monitor <fragmento de caminho>...\n", stderr); return 2; }
  for (int i = 1; i < argc; ++i) g_fragments.push_back(lower(argv[i]));
  g_self = GetCurrentProcessId();

  auto buf = props_buffer();
  auto* props = reinterpret_cast<EVENT_TRACE_PROPERTIES*>(buf.data());
  ControlTraceW(0, kSession, props, EVENT_TRACE_CONTROL_STOP);  // sessão órfã de uma execução anterior
  buf = props_buffer(); props = reinterpret_cast<EVENT_TRACE_PROPERTIES*>(buf.data());
  ULONG st = StartTraceW(&g_session, kSession, props);
  if (st != ERROR_SUCCESS) {
    std::printf("{\"type\":\"unavailable\",\"reason\":\"%s\",\"code\":%lu}\n", st == ERROR_ACCESS_DENIED ? "access-denied" : "start-trace-failed", st);
    return 3;
  }
  SetConsoleCtrlHandler(on_ctrl, TRUE);
  st = EnableTraceEx2(g_session, &kKernelFile, EVENT_CONTROL_CODE_ENABLE_PROVIDER, TRACE_LEVEL_INFORMATION, kKeywordCreate, 0, 0, nullptr);
  if (st != ERROR_SUCCESS) {
    std::printf("{\"type\":\"unavailable\",\"reason\":\"%s\",\"code\":%lu}\n", st == ERROR_ACCESS_DENIED ? "access-denied" : "enable-provider-failed", st);
    on_ctrl(0);
    return 4;
  }
  EVENT_TRACE_LOGFILEW log{};
  log.LoggerName = const_cast<LPWSTR>(kSession);
  log.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
  log.EventRecordCallback = on_event;
  TRACEHANDLE h = OpenTraceW(&log);
  if (h == INVALID_PROCESSTRACE_HANDLE) { std::puts("{\"type\":\"unavailable\",\"reason\":\"open-trace-failed\"}"); on_ctrl(0); return 5; }
  std::printf("{\"type\":\"ready\",\"fragments\":%zu,\"pid\":%lu}\n", g_fragments.size(), g_self);
  CreateThread(nullptr, 0, stats_thread, nullptr, 0, nullptr);
  ProcessTrace(&h, 1, nullptr, nullptr);  // bloqueia até a sessão parar
  CloseTrace(h);
  on_ctrl(0);
  return 0;
}
