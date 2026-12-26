using System;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.VisualStudio.Shell;
using Microsoft.VisualStudio.Shell.Interop;
using Task = System.Threading.Tasks.Task;

namespace UEAutoInclude
{
    [PackageRegistration(UseManagedResourcesOnly = true, AllowsBackgroundLoading = true)]
    [Guid(PackageGuidString)]
    [ProvideMenuResource("Menus.ctmenu", 1)]
    [ProvideAutoLoad(UIContextGuids80.SolutionExists, PackageAutoLoadFlags.BackgroundLoad)]
    public sealed class UEAutoIncludePackage : AsyncPackage
    {
        public const string PackageGuidString = "7E42B91D-5A8C-4F12-9B3E-81C6E4D2F0A5";

        internal UEHeaderIndex HeaderIndex { get; } = new UEHeaderIndex();

        protected override async Task InitializeAsync(CancellationToken cancellationToken, IProgress<ServiceProgressData> progress)
        {
            await JoinableTaskFactory.SwitchToMainThreadAsync(cancellationToken);
            await AddIncludeCommand.InitializeAsync(this);
            await AddForwardDeclCommand.InitializeAsync(this);
            await RefreshIndexCommand.InitializeAsync(this);
        }
    }
}
