// UTF-8 source. Build from this directory in Windows PowerShell.
// & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /t:winexe /optimize+ /out:一键启动T05.exe /r:System.Windows.Forms.dll Launcher.cs
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("尺方 · T05 工作台")]
[assembly: AssemblyDescription("活动制作工作台启动程序")]
[assembly: AssemblyProduct("尺方")]
[assembly: AssemblyVersion("1.1.0.0")]

internal static class Launcher
{
    private const string Title = "尺方 · T05 工作台";
    private static readonly string Home = AppDomain.CurrentDomain.BaseDirectory;
    private static readonly string Source = Path.Combine(Home, "Source");
    private static readonly string OfflinePage = Path.Combine(Source, "T05.html");

    private static void Add(List<string> list, string candidate)
    {
        if (String.IsNullOrWhiteSpace(candidate)) return;
        try
        {
            string path = Path.GetFullPath(candidate);
            if (path.IndexOf(@"\WindowsApps\", StringComparison.OrdinalIgnoreCase) >= 0 ||
                path.StartsWith(@"\\", StringComparison.Ordinal) || !File.Exists(path)) return;
            if (!list.Exists(p => p.Equals(path, StringComparison.OrdinalIgnoreCase))) list.Add(path);
        }
        catch (Exception) { }
    }

    private static List<string> FindInterpreters()
    {
        var list = new List<string>();
        Add(list, Path.Combine(Home, "Runtime", "python.exe"));
        foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using (RegistryKey core = hive.OpenSubKey(@"Software\Python\PythonCore"))
                {
                    if (core == null) continue;
                    string[] tags = core.GetSubKeyNames();
                    Array.Sort(tags, StringComparer.OrdinalIgnoreCase);
                    Array.Reverse(tags);
                    foreach (string tag in tags)
                    {
                        if (!tag.StartsWith("3.")) continue;
                        using (RegistryKey key = core.OpenSubKey(tag + @"\InstallPath"))
                        {
                            if (key == null) continue;
                            Add(list, key.GetValue("ExecutablePath") as string);
                            string dir = key.GetValue("") as string;
                            if (!String.IsNullOrEmpty(dir)) Add(list, Path.Combine(dir, "python.exe"));
                        }
                    }
                }
            }
            catch (Exception) { }
        }
        Add(list, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "py.exe"));
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        Add(list, Path.Combine(local, @"Programs\Python\Launcher\py.exe"));
        foreach (string raw in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
        {
            string dir = raw.Trim().Trim('"');
            if (dir.Length < 3 || dir[1] != ':' || dir[2] != '\\') continue;
            try
            {
                Add(list, Path.Combine(dir, "python.exe"));
                Add(list, Path.Combine(dir, "py.exe"));
            }
            catch (Exception) { }
        }
        return list;
    }

    private static ProcessStartInfo Python(string exe, string args)
    {
        string prefix = Path.GetFileName(exe).Equals("py.exe", StringComparison.OrdinalIgnoreCase) ? "-3 " : "";
        var info = new ProcessStartInfo(exe, prefix + args);
        info.WorkingDirectory = Source;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        info.WindowStyle = ProcessWindowStyle.Hidden;
        info.EnvironmentVariables["PYTHONUTF8"] = "1";
        info.EnvironmentVariables["PYTHONNOUSERSITE"] = "1";
        info.EnvironmentVariables.Remove("PYTHONHOME");
        info.EnvironmentVariables.Remove("PYTHONPATH");
        return info;
    }

    private static bool Compatible(string exe)
    {
        try
        {
            using (var p = Process.Start(Python(exe, "-B -I -c \"import sys,ssl,http.server,webbrowser;sys.exit(0 if sys.version_info[:2] >= (3,10) else 1)\"")))
            {
                if (p == null) return false;
                if (!p.WaitForExit(6000)) { try { p.Kill(); } catch (Exception) { } return false; }
                return p.ExitCode == 0;
            }
        }
        catch (Exception) { return false; }
    }

    private static int Fallback(string explanation)
    {
        if (File.Exists(OfflinePage))
        {
            string message = explanation + "\r\n\r\n是否先打开离线工作台？可查看场地方案、核算报价、进行本机验收和印刷，在线 AI 功能暂不可用。";
            if (MessageBox.Show(message, Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information) != DialogResult.Yes) return 1;
            try
            {
                Process.Start(new ProcessStartInfo(OfflinePage) { UseShellExecute = true });
                return 0;
            }
            catch (Exception) { explanation = "请在交付包根目录用 Edge 或 Chrome 打开 T05.html。"; }
        }
        MessageBox.Show(explanation, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        return 1;
    }

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        if (!File.Exists(Path.Combine(Source, "assist.py")) || !File.Exists(Path.Combine(Source, "T05.html")))
            return Fallback("未找到工作台组件。请先完整解压交付包，保留启动程序与 Source 文件夹的相对位置。");
        bool found = false;
        foreach (string exe in FindInterpreters())
        {
            if (!Compatible(exe)) continue;
            found = true;
            try
            {
                bool quiet = Array.IndexOf(args, "--quiet") >= 0;
                string options = quiet ? " --quiet" : " --desktop";
                using (Process service = Process.Start(Python(exe, "-B assist.py" + options)))
                {
                    if (service == null) continue;
                    if (!service.WaitForExit(1600) || service.ExitCode == 0) return 0;
                    return Fallback("工作台服务未能启动。请检查项目文件是否已完整解压。");
                }
            }
            catch (Exception) { }
        }
        return Fallback(found ? "无法启动 Python 服务，请检查应用运行权限。" :
            "未找到可用的 Python 3.10 或更高版本。要使用 AI 功能，请安装完整的 Python 3 并重新打开工作台。");
    }
}
