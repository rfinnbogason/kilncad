using System;
using System.Drawing;
using System.Windows.Forms;

namespace Kiln
{
    /// <summary>"Kiln 1.176.0 is ready": Kiln's own window for an update, in Kiln's colours.</summary>
    internal sealed class UpdateDialog : Form
    {
        private static readonly Color Ground = Color.FromArgb(0x0b, 0x10, 0x15);
        private static readonly Color Panel = Color.FromArgb(0x13, 0x1b, 0x23);
        private static readonly Color Text1 = Color.FromArgb(0xf4, 0xf6, 0xf8);
        private static readonly Color Muted = Color.FromArgb(0x9a, 0xa7, 0xb3);
        private static readonly Color Orange = Color.FromArgb(0xff, 0x6a, 0x00);

        private readonly Updater.Release release;
        private readonly Button update = new Button();
        private readonly Button later = new Button();
        private readonly LinkLabel skip = new LinkLabel();
        private readonly ProgressBar progress = new ProgressBar();
        private readonly Label status = new Label();

        /// <summary>The verified installer, once downloaded; the caller starts it and quits Kiln.</summary>
        internal string Installer { get; private set; }

        internal UpdateDialog(Updater.Release release)
        {
            this.release = release;
            Text = "Kiln update";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.CenterParent;
            BackColor = Ground;
            ForeColor = Text1;
            Font = new Font("Segoe UI", 10f);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(520, 400);

            var logo = new PictureBox { Image = Icon.ToBitmap(), SizeMode = PictureBoxSizeMode.Zoom, Location = new Point(24, 24), Size = new Size(40, 40) };
            var title = new Label { Text = "Kiln " + Updater.Format(release.Version) + " is ready", Font = new Font("Segoe UI Semibold", 15f), ForeColor = Text1, AutoSize = true, Location = new Point(76, 22) };
            var subtitle = new Label
            {
                Text = "You have " + Updater.Format(Updater.Current) + ". Updating takes about a minute and Kiln reopens by itself. Your designs and licence stay as they are.",
                ForeColor = Muted, Location = new Point(78, 56), Size = new Size(420, 44),
            };
            var notes = new TextBox
            {
                Text = Tidy(release.Notes),
                Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, BorderStyle = BorderStyle.None,
                BackColor = Panel, ForeColor = Text1, Location = new Point(24, 112), Size = new Size(472, 170),
            };
            // Read-only notes: not a tab stop, so the window doesn't open with all their text selected.
            notes.TabStop = false;
            progress.Location = new Point(24, 296);
            progress.Size = new Size(472, 8);
            progress.Visible = false;
            status.ForeColor = Muted;
            status.Location = new Point(24, 308);
            status.Size = new Size(472, 22);

            update.Text = "Update now";
            update.FlatStyle = FlatStyle.Flat;
            update.FlatAppearance.BorderSize = 0;
            update.BackColor = Orange;
            update.ForeColor = Color.FromArgb(0x1a, 0x0e, 0x05);
            update.Font = new Font("Segoe UI Semibold", 10f);
            update.Location = new Point(352, 342);
            update.Size = new Size(144, 38);
            update.Click += async (sender, e) => await RunUpdate();

            later.Text = "Later";
            later.FlatStyle = FlatStyle.Flat;
            later.FlatAppearance.BorderColor = Color.FromArgb(0x2a, 0x36, 0x42);
            later.BackColor = Ground;
            later.ForeColor = Text1;
            later.Location = new Point(240, 342);
            later.Size = new Size(100, 38);
            later.DialogResult = DialogResult.Cancel;

            skip.Text = "Skip this version";
            skip.LinkColor = Muted;
            skip.ActiveLinkColor = Text1;
            skip.AutoSize = true;
            skip.Location = new Point(24, 352);
            skip.LinkClicked += (sender, e) =>
            {
                Updater.Skipped = Updater.Format(release.Version);
                DialogResult = DialogResult.Cancel;
            };

            Controls.AddRange(new Control[] { logo, title, subtitle, notes, progress, status, update, later, skip });
            AcceptButton = update;
            CancelButton = later;
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            update.Focus();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int dark = 1;
            NativeMethods.DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int));
        }

        private async System.Threading.Tasks.Task RunUpdate()
        {
            update.Enabled = later.Enabled = skip.Enabled = false;
            progress.Visible = true;
            status.Text = "Downloading Kiln " + Updater.Format(release.Version) + "…";
            try
            {
                var report = new Progress<int>(percent => progress.Value = Math.Max(0, Math.Min(100, percent)));
                string installer = await Updater.DownloadAndVerify(release, report);
                status.Text = "Checked. Installing…";
                Installer = installer;
                DialogResult = DialogResult.OK;
            }
            catch (Exception problem)
            {
                progress.Visible = false;
                status.Text = problem is InvalidOperationException ? problem.Message : "The update couldn't be downloaded. Check your internet connection and try again later.";
                status.Height = 40;
                later.Enabled = true;
                later.Text = "Close";
            }
        }

        // GitHub release notes are Markdown; show them as plain text.
        private static string Tidy(string markdown)
        {
            if (string.IsNullOrWhiteSpace(markdown)) return "Improvements and fixes.";
            string text = markdown.Replace("\r\n", "\n").Replace("**", "").Replace("`", "");
            text = System.Text.RegularExpressions.Regex.Replace(text, @"^#+\s*", "", System.Text.RegularExpressions.RegexOptions.Multiline);
            text = System.Text.RegularExpressions.Regex.Replace(text, @"\[([^\]]+)\]\([^)]+\)", "$1");
            if (text.Length > 3000) text = text.Substring(0, 3000) + "…";
            return text.Replace("\n", "\r\n");
        }
    }

    internal static class NativeMethods
    {
        [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
        internal static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    }
}
