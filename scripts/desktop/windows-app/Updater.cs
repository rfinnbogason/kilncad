using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Kiln
{
    /// <summary>
    /// Kiln's updates. Reads the latest release of Kiln's public repository, and when it is newer than this
    /// Kiln, downloads its installer and installs it, but only if the installer's signature matches the
    /// public key built into Kiln (scripts/desktop/update-public-key.txt, made by scripts/release/update-signing.mjs).
    /// A release without a valid signature is never installed, whoever published it.
    ///
    /// KILN_UPDATE_FEED points at another release description, for testing (only https, or http on this computer).
    /// </summary>
    internal static class Updater
    {
        private const string Feed = "https://api.github.com/repos/rfinnbogason/kilncad/releases/latest";

        internal sealed class Release
        {
            internal Version Version;
            internal string Tag;
            internal string Notes;
            internal string InstallerUrl;
            internal string SignatureUrl;
        }

        internal static Version Current
        {
            get
            {
                string text = Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "0.0.0";
                return ParseVersion(text) ?? new Version(0, 0, 0);
            }
        }

        private static string UpdatesFolder
        {
            get
            {
                string folder = Path.Combine(Program.DataFolder, "updates");
                Directory.CreateDirectory(folder);
                return folder;
            }
        }

        private static string SkipFile => Path.Combine(UpdatesFolder, "skip.txt");

        /// <summary>The version the user chose to skip, if any.</summary>
        internal static string Skipped
        {
            get { try { return File.ReadAllText(SkipFile).Trim(); } catch (Exception) { return null; } }
            set { try { File.WriteAllText(SkipFile, value ?? ""); } catch (Exception) { } }
        }

        /// <summary>The newest release, when it is newer than this Kiln and has a signed installer; otherwise null.</summary>
        internal static async Task<Release> FindNewer()
        {
            string feed = Environment.GetEnvironmentVariable("KILN_UPDATE_FEED");
            if (string.IsNullOrWhiteSpace(feed)) feed = Feed;
            if (!Allowed(feed)) return null;

            string json = await Download(feed);
            var serializer = new JavaScriptSerializer();
            var release = serializer.Deserialize<Dictionary<string, object>>(json);
            string tag = release.TryGetValue("tag_name", out object t) ? t as string : null;
            Version version = ParseVersion(tag);
            if (version == null || version <= Current) return null;
            if (release.TryGetValue("draft", out object draft) && draft is bool d && d) return null;
            if (release.TryGetValue("prerelease", out object pre) && pre is bool p && p) return null;

            string installerName = "Kiln-Setup-" + Format(version) + ".exe";
            string installerUrl = null, signatureUrl = null;
            if (release.TryGetValue("assets", out object assets) && assets is System.Collections.ArrayList list)
            {
                foreach (var asset in list.OfType<Dictionary<string, object>>())
                {
                    string name = asset.TryGetValue("name", out object n) ? n as string : null;
                    string url = asset.TryGetValue("browser_download_url", out object u) ? u as string : null;
                    if (name == installerName) installerUrl = url;
                    if (name == installerName + ".sig") signatureUrl = url;
                }
            }
            if (installerUrl == null || signatureUrl == null || !Allowed(installerUrl) || !Allowed(signatureUrl)) return null;
            string notes = release.TryGetValue("body", out object b) ? b as string : "";
            return new Release { Version = version, Tag = tag, Notes = notes ?? "", InstallerUrl = installerUrl, SignatureUrl = signatureUrl };
        }

        /// <summary>
        /// Downloads the release's installer and its signature and checks them. Returns the installer's path, or throws
        /// with a message for the user. A file that fails the check is deleted at once.
        /// </summary>
        internal static async Task<string> DownloadAndVerify(Release release, IProgress<int> progress)
        {
            string installer = Path.Combine(UpdatesFolder, "Kiln-Setup-" + Format(release.Version) + ".exe");
            string signature = await Download(release.SignatureUrl);
            using (var client = NewClient())
            {
                client.DownloadProgressChanged += (sender, e) => progress?.Report(e.ProgressPercentage);
                await client.DownloadFileTaskAsync(new Uri(release.InstallerUrl), installer);
            }
            if (!SignatureMatches(installer, Format(release.Version), signature))
            {
                try { File.Delete(installer); } catch (Exception) { }
                throw new InvalidOperationException("The downloaded update didn't pass Kiln's security check, so it wasn't installed. Your Kiln is unchanged.");
            }
            return installer;
        }

        /// <summary>Starts the verified installer. Kiln then quits; the installer closes it, updates it and opens it again.</summary>
        internal static void Install(string installer)
        {
            Process.Start(new ProcessStartInfo(installer, "/SILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS /RELAUNCH=1") { UseShellExecute = true });
        }

        /// <summary>Removes downloaded installers once this Kiln is that version or newer.</summary>
        internal static void CleanUp()
        {
            try
            {
                foreach (string file in Directory.GetFiles(UpdatesFolder, "Kiln-Setup-*.exe"))
                {
                    Version v = ParseVersion(Path.GetFileNameWithoutExtension(file).Substring("Kiln-Setup-".Length));
                    if (v == null || v <= Current) File.Delete(file);
                }
            }
            catch (Exception) { }
        }

        // The check itself: "kiln-update\n<version>\n<sha256 hex>" signed with ECDSA P-256 / SHA-256 (raw r||s).
        internal static bool SignatureMatches(string file, string version, string signatureBase64)
        {
            try
            {
                byte[] signature = Convert.FromBase64String(signatureBase64.Trim());
                string digest;
                using (var sha = SHA256.Create())
                using (var stream = File.OpenRead(file))
                {
                    digest = string.Concat(sha.ComputeHash(stream).Select(x => x.ToString("x2")));
                }
                byte[] message = Encoding.UTF8.GetBytes("kiln-update\n" + version + "\n" + digest);
                byte[] point = Convert.FromBase64String(UpdateKey.PublicPoint);
                var parameters = new ECParameters
                {
                    Curve = ECCurve.NamedCurves.nistP256,
                    Q = new ECPoint { X = point.Skip(1).Take(32).ToArray(), Y = point.Skip(33).Take(32).ToArray() },
                };
                using (ECDsa key = ECDsa.Create(parameters))
                {
                    return key.VerifyData(message, signature, HashAlgorithmName.SHA256);
                }
            }
            catch (Exception)
            {
                return false;
            }
        }

        private static async Task<string> Download(string url)
        {
            using (var client = NewClient())
            {
                client.Encoding = Encoding.UTF8;
                return await client.DownloadStringTaskAsync(new Uri(url));
            }
        }

        private static WebClient NewClient()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            var client = new WebClient();
            // GitHub's API refuses requests without a User-Agent.
            client.Headers[HttpRequestHeader.UserAgent] = "Kiln/" + Format(Current);
            client.Headers[HttpRequestHeader.Accept] = "application/vnd.github+json, application/octet-stream, */*";
            return client;
        }

        // Updates come over https only; plain http is accepted for a test feed on this computer.
        private static bool Allowed(string url)
        {
            if (!Uri.TryCreate(url, UriKind.Absolute, out Uri uri)) return false;
            if (uri.Scheme == Uri.UriSchemeHttps) return true;
            return uri.Scheme == Uri.UriSchemeHttp && (uri.Host == "127.0.0.1" || uri.Host == "localhost");
        }

        internal static Version ParseVersion(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return null;
            text = text.Trim().TrimStart('v', 'V');
            int plus = text.IndexOfAny(new[] { '+', '-' });
            if (plus >= 0) text = text.Substring(0, plus);
            return Version.TryParse(text, out Version v) ? new Version(v.Major, v.Minor, Math.Max(0, v.Build)) : null;
        }

        internal static string Format(Version v) => v.Major + "." + v.Minor + "." + Math.Max(0, v.Build);
    }
}
