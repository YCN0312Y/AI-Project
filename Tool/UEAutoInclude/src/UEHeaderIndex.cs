using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace UEAutoInclude
{
    internal enum HeaderOrigin
    {
        Project = 0,
        ProjectPlugin = 1,
        EngineRuntime = 2,
        EnginePlugin = 3,
        EngineOther = 4
    }

    internal enum SymbolKind
    {
        Unknown = 0,
        Class = 1,
        Struct = 2,
        EnumClass = 3,
        Namespace = 4
    }

    internal sealed class HeaderCandidate
    {
        public string IncludePath { get; set; }
        public HeaderOrigin Origin { get; set; }
        public string ModuleName { get; set; }
        public SymbolKind Kind { get; set; }
        public int Score { get; set; }

        public string OriginLabel
        {
            get
            {
                switch (Origin)
                {
                    case HeaderOrigin.Project: return "Project";
                    case HeaderOrigin.ProjectPlugin: return "Project Plugin";
                    case HeaderOrigin.EngineRuntime: return "Engine";
                    case HeaderOrigin.EnginePlugin: return "Engine Plugin";
                    default: return "Engine Other";
                }
            }
        }
    }

    internal sealed class UEHeaderIndex
    {
        private readonly object _syncLock = new object();

        // Symbol -> list of candidates
        private Dictionary<string, List<HeaderCandidate>> _engineSymbols = new Dictionary<string, List<HeaderCandidate>>(StringComparer.Ordinal);
        private Dictionary<string, List<HeaderCandidate>> _projectSymbols = new Dictionary<string, List<HeaderCandidate>>(StringComparer.Ordinal);

        private string _indexedProjectRoot;
        private string _indexedEngineRoot;
        private bool _isLoaded;

        // Matches UE C++ class / struct / enum definitions (excludes forward declarations ending with ';')
        private static readonly Regex TypeDeclRegex = new Regex(
            @"(?:^|\n)\s*(?<kw>class|struct)\s+(?:alignas\s*\([^)]*\)\s+)?(?:[A-Z0-9_]+_API\s+)?(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*(?:final\s*)?(?::|\{)",
            RegexOptions.Compiled | RegexOptions.Multiline);

        private static readonly Regex EnumDeclRegex = new Regex(
            @"(?:^|\n)\s*enum\s+(?:class\s+|struct\s+)?(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*(?::|\{)",
            RegexOptions.Compiled | RegexOptions.Multiline);

        private static readonly Regex NamespaceDeclRegex = new Regex(
            @"(?:^|\n)\s*namespace\s+(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*\{",
            RegexOptions.Compiled | RegexOptions.Multiline);

        private static readonly Regex EngineAssociationRegex = new Regex(
            @"""EngineAssociation""\s*:\s*""(?<ver>[^""]+)""",
            RegexOptions.Compiled);

        private static readonly Regex ShortIncludePathRegex = new Regex(
            @"(?:Public|Private)IncludePaths\.Add(?:Range)?\s*\([^)]*ModuleDirectory",
            RegexOptions.Compiled);

        public int TotalSymbolCount
        {
            get
            {
                lock (_syncLock)
                {
                    return _engineSymbols.Count + _projectSymbols.Count;
                }
            }
        }

        public string CurrentEngineRoot
        {
            get { lock (_syncLock) { return _indexedEngineRoot; } }
        }

        public string CurrentProjectRoot
        {
            get { lock (_syncLock) { return _indexedProjectRoot; } }
        }

        public bool IsReadyForDocument(string documentPath)
        {
            string projectRoot = FindUProjectDirectory(documentPath);
            lock (_syncLock)
            {
                return _isLoaded && string.Equals(_indexedProjectRoot, projectRoot, StringComparison.OrdinalIgnoreCase);
            }
        }

        public void EnsureIndexed(string documentPath, bool forceRebuild = false)
        {
            string projectRoot = FindUProjectDirectory(documentPath);
            if (string.IsNullOrEmpty(projectRoot))
            {
                return;
            }

            string engineRoot = FindEngineRoot(projectRoot);

            bool needEngine;
            bool needProject;
            lock (_syncLock)
            {
                needEngine = forceRebuild
                    || !_isLoaded
                    || !string.Equals(_indexedEngineRoot, engineRoot, StringComparison.OrdinalIgnoreCase);
                needProject = forceRebuild
                    || !_isLoaded
                    || !string.Equals(_indexedProjectRoot, projectRoot, StringComparison.OrdinalIgnoreCase);
            }

            Dictionary<string, List<HeaderCandidate>> newEngine = null;
            Dictionary<string, List<HeaderCandidate>> newProject = null;

            if (needEngine && !string.IsNullOrEmpty(engineRoot))
            {
                newEngine = LoadOrBuildEngineIndex(engineRoot, forceRebuild);
            }

            if (needProject)
            {
                newProject = BuildProjectIndex(projectRoot);
            }

            lock (_syncLock)
            {
                if (newEngine != null)
                {
                    _engineSymbols = newEngine;
                    _indexedEngineRoot = engineRoot;
                }
                if (newProject != null)
                {
                    _projectSymbols = newProject;
                    _indexedProjectRoot = projectRoot;
                }
                _isLoaded = true;
            }
        }

        public void RefreshProjectOnly(string documentPath)
        {
            string projectRoot = FindUProjectDirectory(documentPath);
            if (string.IsNullOrEmpty(projectRoot))
            {
                return;
            }

            var rebuilt = BuildProjectIndex(projectRoot);
            lock (_syncLock)
            {
                _projectSymbols = rebuilt;
                _indexedProjectRoot = projectRoot;
            }
        }

        public SymbolKind TryGetSymbolKind(string symbol)
        {
            if (string.IsNullOrWhiteSpace(symbol)) return SymbolKind.Unknown;

            lock (_syncLock)
            {
                if (_projectSymbols != null && _projectSymbols.TryGetValue(symbol, out var projList) && projList.Count > 0)
                {
                    return projList[0].Kind;
                }
                if (_engineSymbols != null && _engineSymbols.TryGetValue(symbol, out var engList) && engList.Count > 0)
                {
                    return engList[0].Kind;
                }
            }
            return SymbolKind.Unknown;
        }

        public List<HeaderCandidate> Lookup(string symbol, string currentDocumentPath)
        {
            if (string.IsNullOrWhiteSpace(symbol))
            {
                return new List<HeaderCandidate>();
            }

            var merged = new Dictionary<string, HeaderCandidate>(StringComparer.OrdinalIgnoreCase);

            lock (_syncLock)
            {
                AddMatches(_projectSymbols, symbol, merged);
                AddMatches(_engineSymbols, symbol, merged);

                // UE UInterface convenience: if symbol starts with 'I', also check 'U' twin (and vice versa)
                if (symbol.Length > 2 && symbol[0] == 'I' && char.IsUpper(symbol[1]))
                {
                    string uName = "U" + symbol.Substring(1);
                    AddMatches(_projectSymbols, uName, merged);
                    AddMatches(_engineSymbols, uName, merged);
                }
            }

            string currentFileName = string.IsNullOrEmpty(currentDocumentPath)
                ? string.Empty
                : Path.GetFileName(currentDocumentPath);

            string strippedSymbol = StripUEPrefix(symbol);

            var results = new List<HeaderCandidate>(merged.Values.Count);
            foreach (var cand in merged.Values)
            {
                string candFile = Path.GetFileName(cand.IncludePath);
                if (!string.IsNullOrEmpty(currentFileName)
                    && string.Equals(candFile, currentFileName, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var scored = new HeaderCandidate
                {
                    IncludePath = cand.IncludePath,
                    Origin = cand.Origin,
                    ModuleName = cand.ModuleName,
                    Score = ComputeScore(cand, symbol, strippedSymbol)
                };
                results.Add(scored);
            }

            results.Sort((a, b) =>
            {
                int cmp = b.Score.CompareTo(a.Score);
                if (cmp != 0) return cmp;
                cmp = a.IncludePath.Length.CompareTo(b.IncludePath.Length);
                if (cmp != 0) return cmp;
                return string.Compare(a.IncludePath, b.IncludePath, StringComparison.OrdinalIgnoreCase);
            });

            return results;
        }

        public List<HeaderCandidate> LookupPrefixFallback(string partialSymbol, string currentDocumentPath, int maxResults = 12)
        {
            if (string.IsNullOrWhiteSpace(partialSymbol) || partialSymbol.Length < 4)
            {
                return new List<HeaderCandidate>();
            }

            var merged = new Dictionary<string, HeaderCandidate>(StringComparer.OrdinalIgnoreCase);
            lock (_syncLock)
            {
                CollectPrefixMatches(_projectSymbols, partialSymbol, merged, maxResults);
                if (merged.Count < maxResults)
                {
                    CollectPrefixMatches(_engineSymbols, partialSymbol, merged, maxResults);
                }
            }

            string currentFileName = string.IsNullOrEmpty(currentDocumentPath)
                ? string.Empty
                : Path.GetFileName(currentDocumentPath);
            string strippedSymbol = StripUEPrefix(partialSymbol);

            var results = new List<HeaderCandidate>();
            foreach (var cand in merged.Values)
            {
                string candFile = Path.GetFileName(cand.IncludePath);
                if (!string.IsNullOrEmpty(currentFileName)
                    && string.Equals(candFile, currentFileName, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                results.Add(new HeaderCandidate
                {
                    IncludePath = cand.IncludePath,
                    Origin = cand.Origin,
                    ModuleName = cand.ModuleName,
                    Score = ComputeScore(cand, partialSymbol, strippedSymbol)
                });
            }

            results.Sort((a, b) => b.Score.CompareTo(a.Score));
            return results;
        }

        private static void CollectPrefixMatches(
            Dictionary<string, List<HeaderCandidate>> map,
            string prefix,
            Dictionary<string, HeaderCandidate> dest,
            int maxResults)
        {
            if (map == null) return;
            foreach (var kv in map)
            {
                if (kv.Key.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    foreach (var item in kv.Value)
                    {
                        if (!dest.ContainsKey(item.IncludePath))
                        {
                            dest[item.IncludePath] = item;
                            if (dest.Count >= maxResults) return;
                        }
                    }
                }
            }
        }

        private static void AddMatches(
            Dictionary<string, List<HeaderCandidate>> map,
            string symbol,
            Dictionary<string, HeaderCandidate> dest)
        {
            if (map == null || !map.TryGetValue(symbol, out var list))
            {
                return;
            }

            foreach (var item in list)
            {
                if (!dest.ContainsKey(item.IncludePath))
                {
                    dest[item.IncludePath] = item;
                }
            }
        }

        private static int ComputeScore(HeaderCandidate candidate, string symbol, string strippedSymbol)
        {
            int score = 0;

            switch (candidate.Origin)
            {
                case HeaderOrigin.Project: score += 1000; break;
                case HeaderOrigin.ProjectPlugin: score += 850; break;
                case HeaderOrigin.EngineRuntime: score += 700; break;
                case HeaderOrigin.EnginePlugin: score += 650; break;
                case HeaderOrigin.EngineOther: score += 400; break;
            }

            string fileNameNoExt = Path.GetFileNameWithoutExtension(candidate.IncludePath);
            if (string.Equals(fileNameNoExt, symbol, StringComparison.OrdinalIgnoreCase))
            {
                score += 450;
            }
            else if (string.Equals(fileNameNoExt, strippedSymbol, StringComparison.OrdinalIgnoreCase))
            {
                score += 400;
            }
            else if (fileNameNoExt.IndexOf(strippedSymbol, StringComparison.OrdinalIgnoreCase) >= 0)
            {
                score += 150;
            }

            string lowerPath = candidate.IncludePath.ToLowerInvariant();
            if (lowerPath.Contains("internal/") || lowerPath.Contains("private/") || lowerPath.Contains("detail/"))
            {
                score -= 300;
            }
            if (lowerPath.Contains("deprecated") || lowerPath.Contains("legacy"))
            {
                score -= 200;
            }

            // Slight preference for well-known core modules
            if (string.Equals(candidate.ModuleName, "Engine", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "Core", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "CoreUObject", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "GameplayAbilities", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "GameplayTags", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "EnhancedInput", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "CommonUI", StringComparison.OrdinalIgnoreCase)
                || string.Equals(candidate.ModuleName, "UMG", StringComparison.OrdinalIgnoreCase))
            {
                score += 80;
            }

            // Shorter paths are generally cleaner public headers
            score -= candidate.IncludePath.Length / 4;

            return score;
        }

        private static string StripUEPrefix(string symbol)
        {
            if (symbol.Length > 2 && char.IsUpper(symbol[1]))
            {
                char p = symbol[0];
                if (p == 'U' || p == 'A' || p == 'F' || p == 'E' || p == 'I' || p == 'T' || p == 'S')
                {
                    return symbol.Substring(1);
                }
            }
            return symbol;
        }

        #region Project & Engine Discovery

        public static string FindUProjectDirectory(string startPath)
        {
            if (string.IsNullOrEmpty(startPath))
            {
                return null;
            }

            string dir = File.Exists(startPath) ? Path.GetDirectoryName(startPath) : startPath;
            while (!string.IsNullOrEmpty(dir))
            {
                try
                {
                    if (Directory.EnumerateFiles(dir, "*.uproject", SearchOption.TopDirectoryOnly).Any())
                    {
                        return dir;
                    }
                }
                catch
                {
                    // Ignore inaccessible directory
                }
                dir = Path.GetDirectoryName(dir);
            }
            return null;
        }

        private static string FindEngineRoot(string projectRoot)
        {
            try
            {
                string uprojectPath = Directory.EnumerateFiles(projectRoot, "*.uproject", SearchOption.TopDirectoryOnly).FirstOrDefault();
                if (!string.IsNullOrEmpty(uprojectPath))
                {
                    string content = File.ReadAllText(uprojectPath);
                    Match m = EngineAssociationRegex.Match(content);
                    if (m.Success)
                    {
                        string ver = m.Groups["ver"].Value.Trim();

                        // 1. Launcher install in HKLM
                        string fromHklm = ReadRegistryValue(RegistryHive.LocalMachine, $@"SOFTWARE\EpicGames\Unreal Engine\{ver}", "InstalledDirectory");
                        if (IsValidEngineRoot(fromHklm)) return fromHklm;

                        // 2. Source/custom build in HKCU
                        string fromHkcu = ReadRegistryValue(RegistryHive.CurrentUser, @"SOFTWARE\Epic Games\Unreal Engine\Builds", ver);
                        if (IsValidEngineRoot(fromHkcu)) return fromHkcu;
                    }
                }

                // 3. Fallback: inspect .rsp / .dep.json in Intermediate to find Engine/Source path
                string intermediateDir = Path.Combine(projectRoot, "Intermediate", "Build");
                if (Directory.Exists(intermediateDir))
                {
                    foreach (string depFile in Directory.EnumerateFiles(intermediateDir, "*.dep.json", SearchOption.AllDirectories).Take(5))
                    {
                        string text = File.ReadAllText(depFile);
                        Match match = Regex.Match(text, @"""(?<path>[A-Za-z]:\\\\[^""]+?\\\\Engine)\\\\Source\\\\", RegexOptions.IgnoreCase);
                        if (match.Success)
                        {
                            string candidate = match.Groups["path"].Value.Replace("\\\\", "\\");
                            string parent = Path.GetDirectoryName(candidate);
                            if (IsValidEngineRoot(parent)) return parent;
                        }
                    }
                }
            }
            catch
            {
                // Ignore discovery errors
            }

            return null;
        }

        private static bool IsValidEngineRoot(string path)
        {
            return !string.IsNullOrEmpty(path) && Directory.Exists(Path.Combine(path, "Engine", "Source"));
        }

        private static string ReadRegistryValue(RegistryHive hive, string subKey, string valueName)
        {
            foreach (var view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
            {
                try
                {
                    using (var baseKey = RegistryKey.OpenBaseKey(hive, view))
                    using (var key = baseKey.OpenSubKey(subKey))
                    {
                        if (key?.GetValue(valueName) is string val && !string.IsNullOrEmpty(val))
                        {
                            return val;
                        }
                    }
                }
                catch
                {
                    // Try next view
                }
            }
            return null;
        }

        #endregion

        #region Indexing

        private static Dictionary<string, List<HeaderCandidate>> BuildProjectIndex(string projectRoot)
        {
            var bag = new ConcurrentDictionary<string, ConcurrentBag<HeaderCandidate>>(StringComparer.Ordinal);
            var filesToScan = new List<(string FullPath, string IncludePath, HeaderOrigin Origin, string ModuleName)>();

            // 1. Project Source/
            string sourceDir = Path.Combine(projectRoot, "Source");
            if (Directory.Exists(sourceDir))
            {
                foreach (string moduleDir in Directory.EnumerateDirectories(sourceDir))
                {
                    string moduleName = Path.GetFileName(moduleDir);
                    bool usesShortModulePaths = CheckModuleUsesShortPaths(moduleDir);

                    foreach (string header in EnumerateHeadersSafe(moduleDir))
                    {
                        string incPath = ComputeProjectIncludePath(header, sourceDir, moduleDir, usesShortModulePaths);
                        if (!string.IsNullOrEmpty(incPath))
                        {
                            filesToScan.Add((header, incPath, HeaderOrigin.Project, moduleName));
                        }
                    }
                }
            }

            // 2. Project Plugins/*/Source/
            string pluginsDir = Path.Combine(projectRoot, "Plugins");
            if (Directory.Exists(pluginsDir))
            {
                CollectPluginHeaders(pluginsDir, HeaderOrigin.ProjectPlugin, filesToScan);
            }

            Parallel.ForEach(filesToScan, item =>
            {
                ScanHeaderFile(item.FullPath, item.IncludePath, item.Origin, item.ModuleName, bag);
            });

            return FinalizeDictionary(bag);
        }

        private static bool CheckModuleUsesShortPaths(string moduleDir)
        {
            try
            {
                string buildCs = Directory.EnumerateFiles(moduleDir, "*.Build.cs", SearchOption.TopDirectoryOnly).FirstOrDefault();
                if (!string.IsNullOrEmpty(buildCs))
                {
                    string text = File.ReadAllText(buildCs);
                    return ShortIncludePathRegex.IsMatch(text);
                }
            }
            catch
            {
                // Ignore
            }
            return false;
        }

        private static string ComputeProjectIncludePath(string headerFullPath, string sourceDir, string moduleDir, bool usesShortModulePaths)
        {
            string relToModule = GetRelativeUnixPath(moduleDir, headerFullPath);

            // Standard Public/ or Classes/ stripping
            if (relToModule.StartsWith("Public/", StringComparison.OrdinalIgnoreCase))
            {
                return relToModule.Substring("Public/".Length);
            }
            if (relToModule.StartsWith("Classes/", StringComparison.OrdinalIgnoreCase))
            {
                return relToModule.Substring("Classes/".Length);
            }
            if (relToModule.StartsWith("Private/", StringComparison.OrdinalIgnoreCase))
            {
                return relToModule.Substring("Private/".Length);
            }

            // If Build.cs adds ModuleDirectory to Public/PrivateIncludePaths, omit ModuleName/ prefix
            if (usesShortModulePaths)
            {
                return relToModule;
            }

            return GetRelativeUnixPath(sourceDir, headerFullPath);
        }

        private static Dictionary<string, List<HeaderCandidate>> LoadOrBuildEngineIndex(string engineRoot, bool forceRebuild)
        {
            string cachePath = GetEngineCachePath(engineRoot);
            if (!forceRebuild && File.Exists(cachePath))
            {
                var cached = TryLoadCache(cachePath);
                if (cached != null && cached.Count > 0)
                {
                    return cached;
                }
            }

            var bag = new ConcurrentDictionary<string, ConcurrentBag<HeaderCandidate>>(StringComparer.Ordinal);
            var filesToScan = new List<(string FullPath, string IncludePath, HeaderOrigin Origin, string ModuleName)>();

            // Engine/Source/Runtime/<Module>/(Public|Classes)
            string runtimeDir = Path.Combine(engineRoot, "Engine", "Source", "Runtime");
            if (Directory.Exists(runtimeDir))
            {
                CollectEngineSourceModules(runtimeDir, HeaderOrigin.EngineRuntime, filesToScan);
            }

            // Engine/Plugins/**/Source/<Module>/(Public|Classes)
            string enginePluginsDir = Path.Combine(engineRoot, "Engine", "Plugins");
            if (Directory.Exists(enginePluginsDir))
            {
                CollectPluginHeaders(enginePluginsDir, HeaderOrigin.EnginePlugin, filesToScan);
            }

            Parallel.ForEach(filesToScan, item =>
            {
                ScanHeaderFile(item.FullPath, item.IncludePath, item.Origin, item.ModuleName, bag);
            });

            var result = FinalizeDictionary(bag);
            TrySaveCache(cachePath, result);
            return result;
        }

        private static void CollectEngineSourceModules(
            string categoryDir,
            HeaderOrigin origin,
            List<(string FullPath, string IncludePath, HeaderOrigin Origin, string ModuleName)> output)
        {
            try
            {
                foreach (string moduleDir in Directory.EnumerateDirectories(categoryDir))
                {
                    string moduleName = Path.GetFileName(moduleDir);
                    foreach (string sub in new[] { "Public", "Classes" })
                    {
                        string subDir = Path.Combine(moduleDir, sub);
                        if (!Directory.Exists(subDir)) continue;

                        foreach (string header in EnumerateHeadersSafe(subDir))
                        {
                            string inc = GetRelativeUnixPath(subDir, header);
                            output.Add((header, inc, origin, moduleName));
                        }
                    }
                }
            }
            catch
            {
                // Ignore
            }
        }

        private static void CollectPluginHeaders(
            string pluginsRoot,
            HeaderOrigin origin,
            List<(string FullPath, string IncludePath, HeaderOrigin Origin, string ModuleName)> output)
        {
            var stack = new Stack<string>();
            stack.Push(pluginsRoot);

            while (stack.Count > 0)
            {
                string current = stack.Pop();
                try
                {
                    string sourceDir = Path.Combine(current, "Source");
                    if (Directory.Exists(sourceDir))
                    {
                        CollectEngineSourceModules(sourceDir, origin, output);
                        continue; // Don't recurse inside a plugin's own subdirectories
                    }

                    foreach (string child in Directory.EnumerateDirectories(current))
                    {
                        string name = Path.GetFileName(child);
                        if (name.Equals("Intermediate", StringComparison.OrdinalIgnoreCase)
                            || name.Equals("Binaries", StringComparison.OrdinalIgnoreCase)
                            || name.Equals("Content", StringComparison.OrdinalIgnoreCase)
                            || name.Equals("Resources", StringComparison.OrdinalIgnoreCase)
                            || name.Equals("ThirdParty", StringComparison.OrdinalIgnoreCase)
                            || name.StartsWith("."))
                        {
                            continue;
                        }
                        stack.Push(child);
                    }
                }
                catch
                {
                    // Ignore
                }
            }
        }

        private static IEnumerable<string> EnumerateHeadersSafe(string rootDir)
        {
            var stack = new Stack<string>();
            stack.Push(rootDir);

            while (stack.Count > 0)
            {
                string dir = stack.Pop();
                IEnumerable<string> files;
                try
                {
                    files = Directory.EnumerateFiles(dir, "*.h");
                }
                catch
                {
                    continue;
                }

                foreach (string file in files)
                {
                    if (file.EndsWith(".generated.h", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }
                    yield return file;
                }

                try
                {
                    foreach (string sub in Directory.EnumerateDirectories(dir))
                    {
                        string name = Path.GetFileName(sub);
                        if (name.Equals("ThirdParty", StringComparison.OrdinalIgnoreCase)
                            || name.Equals("Tests", StringComparison.OrdinalIgnoreCase)
                            || name.StartsWith("."))
                        {
                            continue;
                        }
                        stack.Push(sub);
                    }
                }
                catch
                {
                    // Ignore
                }
            }
        }

        private static void ScanHeaderFile(
            string fullPath,
            string includePath,
            HeaderOrigin origin,
            string moduleName,
            ConcurrentDictionary<string, ConcurrentBag<HeaderCandidate>> bag)
        {
            string content;
            try
            {
                var info = new FileInfo(fullPath);
                if (info.Length == 0 || info.Length > 2 * 1024 * 1024)
                {
                    return;
                }
                content = File.ReadAllText(fullPath);
            }
            catch
            {
                return;
            }

            var symbolsInFile = new Dictionary<string, SymbolKind>(StringComparer.Ordinal);

            foreach (Match m in TypeDeclRegex.Matches(content))
            {
                string name = m.Groups["name"].Value;
                if (IsValidSymbolName(name))
                {
                    SymbolKind kind = m.Groups["kw"].Value == "struct" ? SymbolKind.Struct : SymbolKind.Class;
                    symbolsInFile[name] = kind;
                }
            }

            foreach (Match m in EnumDeclRegex.Matches(content))
            {
                string name = m.Groups["name"].Value;
                if (IsValidSymbolName(name) && !symbolsInFile.ContainsKey(name))
                {
                    symbolsInFile[name] = SymbolKind.EnumClass;
                }
            }

            // Index namespaces in project headers (e.g. YCNGameplayTags, Debug)
            if (origin == HeaderOrigin.Project || origin == HeaderOrigin.ProjectPlugin)
            {
                foreach (Match m in NamespaceDeclRegex.Matches(content))
                {
                    string name = m.Groups["name"].Value;
                    if (IsValidSymbolName(name) && !symbolsInFile.ContainsKey(name))
                    {
                        symbolsInFile[name] = SymbolKind.Namespace;
                    }
                }
            }

            if (symbolsInFile.Count == 0)
            {
                return;
            }

            foreach (var kv in symbolsInFile)
            {
                var candidate = new HeaderCandidate
                {
                    IncludePath = includePath,
                    Origin = origin,
                    ModuleName = moduleName,
                    Kind = kv.Value
                };
                var list = bag.GetOrAdd(kv.Key, _ => new ConcurrentBag<HeaderCandidate>());
                list.Add(candidate);
            }
        }

        private static bool IsValidSymbolName(string name)
        {
            if (string.IsNullOrEmpty(name) || name.Length < 2) return false;
            if (name == "Type" || name == "Private" || name == "Internal" || name == "UE") return false;
            return true;
        }

        private static Dictionary<string, List<HeaderCandidate>> FinalizeDictionary(
            ConcurrentDictionary<string, ConcurrentBag<HeaderCandidate>> bag)
        {
            var result = new Dictionary<string, List<HeaderCandidate>>(bag.Count, StringComparer.Ordinal);
            foreach (var kv in bag)
            {
                var dedup = new Dictionary<string, HeaderCandidate>(StringComparer.OrdinalIgnoreCase);
                foreach (var c in kv.Value)
                {
                    if (!dedup.ContainsKey(c.IncludePath))
                    {
                        dedup[c.IncludePath] = c;
                    }
                }
                result[kv.Key] = dedup.Values.ToList();
            }
            return result;
        }

        private static string GetRelativeUnixPath(string rootDir, string fullPath)
        {
            string normalizedRoot = rootDir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (fullPath.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
            {
                return fullPath.Substring(normalizedRoot.Length).Replace('\\', '/');
            }
            return fullPath.Replace('\\', '/');
        }

        #endregion

        #region Lightweight Disk Cache

        private static string GetEngineCachePath(string engineRoot)
        {
            string cacheDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "UEAutoInclude");
            Directory.CreateDirectory(cacheDir);

            using (var sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(engineRoot.ToLowerInvariant()));
                string shortHash = BitConverter.ToString(hash).Replace("-", "").Substring(0, 12);
                return Path.Combine(cacheDir, $"engine_{shortHash}_v2.cache");
            }
        }

        private static Dictionary<string, List<HeaderCandidate>> TryLoadCache(string cachePath)
        {
            try
            {
                var result = new Dictionary<string, List<HeaderCandidate>>(65536, StringComparer.Ordinal);
                foreach (string line in File.ReadLines(cachePath, Encoding.UTF8))
                {
                    string[] parts = line.Split('|');
                    if (parts.Length != 5) continue;

                    string sym = parts[0];
                    var cand = new HeaderCandidate
                    {
                        IncludePath = parts[1],
                        Origin = (HeaderOrigin)int.Parse(parts[2]),
                        ModuleName = parts[3],
                        Kind = (SymbolKind)int.Parse(parts[4])
                    };

                    if (!result.TryGetValue(sym, out var list))
                    {
                        list = new List<HeaderCandidate>(2);
                        result[sym] = list;
                    }
                    list.Add(cand);
                }
                return result;
            }
            catch
            {
                return null;
            }
        }

        private static void TrySaveCache(string cachePath, Dictionary<string, List<HeaderCandidate>> data)
        {
            try
            {
                using (var writer = new StreamWriter(cachePath, false, Encoding.UTF8))
                {
                    foreach (var kv in data)
                    {
                        foreach (var cand in kv.Value)
                        {
                            writer.Write(kv.Key);
                            writer.Write('|');
                            writer.Write(cand.IncludePath);
                            writer.Write('|');
                            writer.Write((int)cand.Origin);
                            writer.Write('|');
                            writer.Write(cand.ModuleName ?? string.Empty);
                            writer.Write('|');
                            writer.WriteLine((int)cand.Kind);
                        }
                    }
                }
            }
            catch
            {
                // Cache write failure is non-fatal
            }
        }

        #endregion
    }
}
