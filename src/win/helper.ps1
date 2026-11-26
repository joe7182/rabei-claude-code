# Agent Huddle window helper (Windows). Reads one command per line on stdin, answers one JSON line.
#   focus <pid> <base64 utf8 hint>   bring the window that hosts process <pid> to the front
#   host  <pid>                      name of the app that hosts process <pid>
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Huddle {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct PROCESSENTRY32 { public uint dwSize, cntUsage, th32ProcessID; public IntPtr th32DefaultHeapID; public uint th32ModuleID, cntThreads, th32ParentProcessID; public int pcPriClassBase; public uint dwFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile; }
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateToolhelp32Snapshot(uint f, uint p);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr h, ref PROCESSENTRY32 e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr h, ref PROCESSENTRY32 e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);

  static string Esc(string s) { return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", " ").Replace("\r", " ").Replace("\t", " "); }

  // Walk up the parent chain of pid and return the first ancestor that owns a visible titled window.
  static bool Find(uint pid, string hint, out IntPtr win, out string name, out string title) {
    var parent = new Dictionary<uint, uint>(); var exe = new Dictionary<uint, string>();
    IntPtr snap = CreateToolhelp32Snapshot(2, 0);
    var e = new PROCESSENTRY32(); e.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32));
    if (Process32FirstW(snap, ref e)) do { parent[e.th32ProcessID] = e.th32ParentProcessID; exe[e.th32ProcessID] = e.szExeFile; } while (Process32NextW(snap, ref e));
    CloseHandle(snap);
    var wins = new Dictionary<uint, List<KeyValuePair<IntPtr, string>>>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true;
      var sb = new StringBuilder(512); GetWindowTextW(h, sb, 512);
      if (sb.Length == 0) return true;
      uint p; GetWindowThreadProcessId(h, out p);
      if (!wins.ContainsKey(p)) wins[p] = new List<KeyValuePair<IntPtr, string>>();
      wins[p].Add(new KeyValuePair<IntPtr, string>(h, sb.ToString()));
      return true;
    }, IntPtr.Zero);
    win = IntPtr.Zero; name = ""; title = "";
    uint cur = pid;
    for (int i = 0; i < 24 && cur != 0 && exe.ContainsKey(cur); i++) {
      if (wins.ContainsKey(cur)) {
        var list = wins[cur]; var pick = list[0];
        if (!string.IsNullOrEmpty(hint)) foreach (var w in list) if (w.Value.IndexOf(hint, StringComparison.OrdinalIgnoreCase) >= 0) { pick = w; break; }
        win = pick.Key; title = pick.Value; name = exe[cur]; return true;
      }
      uint up; if (!parent.TryGetValue(cur, out up) || up == cur) break; cur = up;
    }
    return false;
  }

  public static string Host(uint pid) {
    IntPtr w; string n, t;
    return Find(pid, null, out w, out n, out t) ? "{\"ok\":true,\"name\":\"" + Esc(n) + "\",\"title\":\"" + Esc(t) + "\"}" : "{\"ok\":false}";
  }
  public static string Focus(uint pid, string hint) {
    IntPtr w; string n, t;
    if (!Find(pid, hint, out w, out n, out t)) return "{\"ok\":false,\"error\":\"no window found for this agent\"}";
    if (IsIconic(w)) ShowWindowAsync(w, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero); // tap ALT so Windows lets us take the foreground
    BringWindowToTop(w);
    bool ok = SetForegroundWindow(w);
    return "{\"ok\":" + (ok ? "true" : "false") + ",\"name\":\"" + Esc(n) + "\",\"title\":\"" + Esc(t) + "\"}";
  }
}
'@
[Console]::Out.WriteLine('{"ready":true}')
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $p = $line.Trim().Split(' ')
  try {
    if ($p[0] -eq 'focus') {
      $hint = ''
      if ($p.Length -gt 2 -and $p[2]) { $hint = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[2])) }
      [Console]::Out.WriteLine([Huddle]::Focus([uint32]$p[1], $hint))
    } elseif ($p[0] -eq 'host') {
      [Console]::Out.WriteLine([Huddle]::Host([uint32]$p[1]))
    } else { [Console]::Out.WriteLine('{"ok":false,"error":"unknown command"}') }
  } catch { [Console]::Out.WriteLine('{"ok":false,"error":"helper error"}') }
}
