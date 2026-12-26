/**
 * Writes the Homebrew formula and the Scoop manifest for the archives in dist/.
 *
 *   node scripts/packages.js [download address]
 *
 * The address defaults to the GitHub release of the current version. The release
 * checks pass a local one, to install the archives before they are published.
 */
import fs from 'node:fs';
import { archiveName } from './build.js';

const root = new URL('../', import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), 'utf8');

const { version, license, repository: { url } } = JSON.parse(read('package.json'));
const repository = url.replace(/^git\+|\.git$/g, '');
const address = process.argv[2] ?? `${repository}/releases/download/v${version}`;
const description = 'Check for traces of known attacks on AI coding agents';

const sums = Object.fromEntries(read('dist/SHA256SUMS').trim().split('\n')
  .map((line) => line.split('  ').reverse()));

function download(target) {
  const name = archiveName(target);
  if (!sums[name]) throw new Error(`Missing from SHA256SUMS: ${name}`);
  return { url: `${address}/${name}`, hash: sums[name] };
}

function formula() {
  const choice = (block, target) => {
    const file = download(target);
    return `    ${block} do\n      url "${file.url}"\n      sha256 "${file.hash}"\n    end`;
  };
  return `class AmISmithed < Formula
  desc "${description}"
  homepage "${repository}"
  version "${version}"
  license "${license}"

  on_macos do
${choice('on_arm', 'macos-arm64')}
${choice('on_intel', 'macos-x64')}
  end

  on_linux do
${choice('on_arm', 'linux-arm64')}
${choice('on_intel', 'linux-x64')}
  end

  def install
    bin.install "am-i-smithed"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/am-i-smithed --version")
  end
end
`;
}

function manifest() {
  return `${JSON.stringify({
    version, description, homepage: repository, license,
    architecture: { '64bit': download('windows-x64') },
    bin: 'am-i-smithed.exe',
  }, null, 4)}\n`;
}

fs.mkdirSync(new URL('Formula/', root), { recursive: true });
fs.mkdirSync(new URL('bucket/', root), { recursive: true });
fs.writeFileSync(new URL('Formula/am-i-smithed.rb', root), formula());
fs.writeFileSync(new URL('bucket/am-i-smithed.json', root), manifest());
