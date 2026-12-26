using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using EnvDTE80;
using Microsoft.VisualStudio;
using Microsoft.VisualStudio.Shell;
using Microsoft.VisualStudio.Shell.Interop;
using Microsoft.VisualStudio.TextManager.Interop;

namespace UEAutoInclude
{
    internal static class EditorTextHelper
    {
        private static readonly Guid OutputPaneGuid = new Guid("E6B5A3C2-4D18-4A9E-9F21-7C3B2D1E5A88");

        public static bool IsCppFile(string docPath)
        {
            if (string.IsNullOrEmpty(docPath)) return false;
            string ext = Path.GetExtension(docPath);
            return ext.Equals(".cpp", StringComparison.OrdinalIgnoreCase)
                || ext.Equals(".h", StringComparison.OrdinalIgnoreCase)
                || ext.Equals(".hpp", StringComparison.OrdinalIgnoreCase)
                || ext.Equals(".inl", StringComparison.OrdinalIgnoreCase);
        }

        public static bool IsHeaderFile(string docPath)
        {
            if (string.IsNullOrEmpty(docPath)) return false;
            string ext = Path.GetExtension(docPath);
            return ext.Equals(".h", StringComparison.OrdinalIgnoreCase)
                || ext.Equals(".hpp", StringComparison.OrdinalIgnoreCase);
        }

        public static string GetDocumentPath(IVsTextLines textLines, DTE2 dte)
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            if (textLines is IPersistFileFormat persistFile
                && persistFile.GetCurFile(out string curFile, out _) == VSConstants.S_OK
                && !string.IsNullOrEmpty(curFile))
            {
                return curFile;
            }

            return dte?.ActiveDocument?.FullName;
        }

        public static string GetSymbolUnderCaret(IVsTextView textView, IVsTextLines textLines)
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            if (textView.GetSelectedText(out string selectedText) == VSConstants.S_OK
                && !string.IsNullOrWhiteSpace(selectedText))
            {
                string trimmed = selectedText.Trim();
                if (Regex.IsMatch(trimmed, @"^[A-Za-z_][A-Za-z0-9_]*$"))
                {
                    return trimmed;
                }
            }

            if (textView.GetCaretPos(out int caretLine, out int caretCol) != VSConstants.S_OK)
            {
                return null;
            }

            if (textLines.GetLengthOfLine(caretLine, out int lineLen) != VSConstants.S_OK || lineLen <= 0)
            {
                return null;
            }

            if (textLines.GetLineText(caretLine, 0, caretLine, lineLen, out string lineText) != VSConstants.S_OK
                || string.IsNullOrEmpty(lineText))
            {
                return null;
            }

            int col = caretCol;
            if (col < 0) col = 0;
            if (col > lineText.Length) col = lineText.Length;

            if (col == lineText.Length || !IsIdentChar(lineText[col]))
            {
                if (col > 0 && IsIdentChar(lineText[col - 1]))
                {
                    col--;
                }
                else
                {
                    return null;
                }
            }

            int start = col;
            while (start > 0 && IsIdentChar(lineText[start - 1]))
            {
                start--;
            }

            int end = col;
            while (end < lineText.Length - 1 && IsIdentChar(lineText[end + 1]))
            {
                end++;
            }

            return lineText.Substring(start, end - start + 1);
        }

        public static bool InsertTextAtLine(IVsTextLines textLines, int lineCount, int insertLine0Based, string textWithTrailingNewline, out int hr)
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            IntPtr pText = IntPtr.Zero;
            try
            {
                if (insertLine0Based < lineCount)
                {
                    pText = Marshal.StringToCoTaskMemUni(textWithTrailingNewline);
                    hr = textLines.ReplaceLines(insertLine0Based, 0, insertLine0Based, 0, pText, textWithTrailingNewline.Length, null);
                }
                else
                {
                    int lastIdx = Math.Max(0, lineCount - 1);
                    textLines.GetLengthOfLine(lastIdx, out int lastLen);
                    string appended = "\r\n" + textWithTrailingNewline.TrimEnd('\r', '\n');
                    pText = Marshal.StringToCoTaskMemUni(appended);
                    hr = textLines.ReplaceLines(lastIdx, lastLen, lastIdx, lastLen, pText, appended.Length, null);
                }
                return hr == VSConstants.S_OK;
            }
            finally
            {
                if (pText != IntPtr.Zero)
                {
                    Marshal.FreeCoTaskMem(pText);
                }
            }
        }

        public static bool IsIdentChar(char c)
        {
            return char.IsLetterOrDigit(c) || c == '_';
        }

        public static void ReportInfo(IVsStatusbar statusBar, string message)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            SetStatus(statusBar, $"YCN: {message}");
            LogToOutput(message);
        }

        public static void SetStatus(IVsStatusbar statusBar, string text)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            statusBar?.SetText(text);
        }

        public static void LogToOutput(string message)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            try
            {
                if (Package.GetGlobalService(typeof(SVsOutputWindow)) is IVsOutputWindow outputWindow)
                {
                    Guid paneGuid = OutputPaneGuid;
                    outputWindow.CreatePane(ref paneGuid, "YCN UE Tools", 1, 1);
                    if (outputWindow.GetPane(ref paneGuid, out IVsOutputWindowPane pane) == VSConstants.S_OK && pane != null)
                    {
                        pane.OutputStringThreadSafe($"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}");
                    }
                }
            }
            catch
            {
                // Ignore logging errors
            }
        }

        public static void ShowMessageBox(IServiceProvider serviceProvider, string message, OLEMSGICON icon)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            VsShellUtilities.ShowMessageBox(
                serviceProvider,
                message,
                "YCN UE Tools",
                icon,
                OLEMSGBUTTON.OLEMSGBUTTON_OK,
                OLEMSGDEFBUTTON.OLEMSGDEFBUTTON_FIRST);
        }
    }
}
