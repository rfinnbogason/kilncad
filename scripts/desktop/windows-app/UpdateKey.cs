using System.IO;

namespace Kiln
{
    /// <summary>
    /// The public half of Kiln's update signing key, built in from scripts/desktop/update-public-key.txt.
    /// Only installers signed with the matching private key (kept by the publisher, never in the repository) are installed.
    /// </summary>
    internal static class UpdateKey
    {
        internal static readonly string PublicPoint = Read();

        private static string Read()
        {
            using (var stream = typeof(UpdateKey).Assembly.GetManifestResourceStream("Kiln.update-public-key.txt"))
            using (var reader = new StreamReader(stream))
            {
                return reader.ReadToEnd().Trim();
            }
        }
    }
}
