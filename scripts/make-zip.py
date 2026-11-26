# Bundles the source (no node_modules) into dist/rabei-source.zip for macOS / Linux users.
import os
import zipfile

KEEP = ['src', 'assets', 'scripts', 'test', 'README.md', 'LICENSE', 'package.json', 'package-lock.json',
        'Start Rabei.bat', 'Start Rabei.command']

os.makedirs('dist', exist_ok=True)
with zipfile.ZipFile('dist/rabei-source.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for k in KEEP:
        if os.path.isdir(k):
            for root, _, files in os.walk(k):
                for f in files:
                    p = os.path.join(root, f)
                    z.write(p, 'rabei/' + p.replace(os.sep, '/'))
        else:
            info = zipfile.ZipInfo.from_file(k, 'rabei/' + k)
            info.compress_type = zipfile.ZIP_DEFLATED
            if k.endswith('.command'):
                info.external_attr = 0o755 << 16
            with open(k, 'rb') as fh:
                z.writestr(info, fh.read())
    print(len(z.namelist()), 'files')
