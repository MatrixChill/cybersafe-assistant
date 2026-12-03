#include <iostream>
#include <string>

#ifdef _WIN32
#include <windows.h>
#include <shellapi.h>
#endif

#include "json_writer.h"
#include "scanner.h"

int main(int argc, char** argv) {
  if (argc >= 2) {
    const std::string a = argv[1];
    if (a == "--version" || a == "-v") {
      std::cout << "cybersafe-scan-engine 0.1.0 (C++17)\n";
      return 0;
    }
    if (a == "--focus-state") {
      // Read-only: user notification state (D3D full screen, presentation mode, etc.).
#ifdef _WIN32
      QUERY_USER_NOTIFICATION_STATE state{};
      if (SHQueryUserNotificationState(&state) != S_OK) {
        std::cout << "{\"ok\":false}" << '\n';
        return 1;
      }
      std::cout << "{\"ok\":true,\"state\":" << static_cast<int>(state) << "}" << '\n';
      return 0;
#else
      std::cout << "{\"ok\":false}" << '\n';
      return 1;
#endif
    }
  }

  if (argc < 2) {
    std::cerr << "Uso: scan-engine <caminho-do-ficheiro>\n";
    std::cerr << "     scan-engine --version\n";
    return 2;
  }

  const std::string path = argv[1];
  const cs::ScanReport r = cs::scan_file(path);
  cs::write_scan_json(std::cout, r);
  std::cout << '\n';
  return 0;
}
