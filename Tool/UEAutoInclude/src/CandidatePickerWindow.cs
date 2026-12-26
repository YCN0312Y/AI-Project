using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace UEAutoInclude
{
    internal sealed class CandidatePickerWindow : Window
    {
        private readonly ListBox _listBox;

        public HeaderCandidate SelectedCandidate { get; private set; }

        public CandidatePickerWindow(string symbol, List<HeaderCandidate> candidates)
        {
            Title = $"UE Auto Include - 选择 {symbol} 的头文件";
            Width = 640;
            Height = 360;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            ResizeMode = ResizeMode.CanResizeWithGrip;
            Background = new SolidColorBrush(Color.FromRgb(30, 30, 30));
            Foreground = Brushes.WhiteSmoke;
            Topmost = true;

            var root = new Grid { Margin = new Thickness(10) };
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            var headerText = new TextBlock
            {
                Text = $"为符号 \"{symbol}\" 找到 {candidates.Count} 个候选头文件（Enter 确认，Esc 取消）：",
                Margin = new Thickness(0, 0, 0, 8),
                Foreground = Brushes.WhiteSmoke,
                FontSize = 13
            };
            Grid.SetRow(headerText, 0);
            root.Children.Add(headerText);

            _listBox = new ListBox
            {
                Background = new SolidColorBrush(Color.FromRgb(37, 37, 38)),
                Foreground = Brushes.WhiteSmoke,
                BorderBrush = new SolidColorBrush(Color.FromRgb(63, 63, 70)),
                FontFamily = new FontFamily("Consolas"),
                FontSize = 13
            };

            foreach (var cand in candidates)
            {
                var item = new ListBoxItem
                {
                    Content = $"[{cand.OriginLabel}]  #include \"{cand.IncludePath}\"",
                    Tag = cand,
                    Padding = new Thickness(6, 4, 6, 4)
                };
                _listBox.Items.Add(item);
            }

            if (_listBox.Items.Count > 0)
            {
                _listBox.SelectedIndex = 0;
            }

            _listBox.MouseDoubleClick += (s, e) => ConfirmSelection();
            _listBox.KeyDown += (s, e) =>
            {
                if (e.Key == Key.Enter)
                {
                    ConfirmSelection();
                    e.Handled = true;
                }
                else if (e.Key == Key.Escape)
                {
                    DialogResult = false;
                    Close();
                    e.Handled = true;
                }
            };

            Grid.SetRow(_listBox, 1);
            root.Children.Add(_listBox);

            var buttonPanel = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Right,
                Margin = new Thickness(0, 10, 0, 0)
            };

            var okBtn = new Button
            {
                Content = "插入 (Enter)",
                Width = 100,
                Height = 28,
                Margin = new Thickness(0, 0, 8, 0),
                IsDefault = true
            };
            okBtn.Click += (s, e) => ConfirmSelection();

            var cancelBtn = new Button
            {
                Content = "取消 (Esc)",
                Width = 90,
                Height = 28,
                IsCancel = true
            };

            buttonPanel.Children.Add(okBtn);
            buttonPanel.Children.Add(cancelBtn);
            Grid.SetRow(buttonPanel, 2);
            root.Children.Add(buttonPanel);

            Content = root;
            Loaded += (s, e) => _listBox.Focus();
        }

        private void ConfirmSelection()
        {
            if (_listBox.SelectedItem is ListBoxItem item && item.Tag is HeaderCandidate cand)
            {
                SelectedCandidate = cand;
                DialogResult = true;
                Close();
            }
        }
    }
}
