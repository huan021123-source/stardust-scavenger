"""把整个游戏打包成一个独立的 HTML 文件，双击就能在浏览器里玩（不需要本地服务器）。
用法：python tools/build-html.py [输出路径]      默认输出到 dist/星屑拾荒者.html

做法：
- js/ 下每个 ES 模块转成 data: URL，用 <script type="importmap"> 按名字映射，
  模块之间的 './xxx.js' 引用改成映射名（循环引用也能正常工作）
- assets/sprites/*.png 内联成 data: URL，loadImage 遇到这些路径时直接用内联数据
- index.html 里开发用的 ?sim 模拟器入口去掉
"""
import base64, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', '星屑拾荒者.html')
JS = os.path.join(ROOT, 'js')

def b64(data):
    return base64.b64encode(data).decode('ascii')

SPEC = re.compile(r"""((?:\bfrom|\bimport)\s*\(?\s*)(['"])\./([\w\-]+\.js)\2""")

def rewrite(src, name):
    src = SPEC.sub(lambda m: f"{m.group(1)}{m.group(2)}game:{m.group(3)}{m.group(2)}", src)
    if name == 'platform.js':                     # 图片走内联数据
        old = 'im.src = src;'
        assert src.count(old) == 1, 'platform.js 的 loadImage 变了，请更新打包脚本'
        src = src.replace(old, "im.src = (typeof window !== 'undefined' && window.__ASSETS && window.__ASSETS[src]) || src;")
    return src

imports = {}
for fn in sorted(os.listdir(JS)):
    if not fn.endswith('.js'):
        continue
    src = open(os.path.join(JS, fn), encoding='utf-8').read()
    src = rewrite(src, fn)
    imports[f'game:{fn}'] = 'data:text/javascript;charset=utf-8;base64,' + b64(src.encode('utf-8'))

assets = {}
SP = os.path.join(ROOT, 'assets', 'sprites')
for fn in sorted(os.listdir(SP)):
    if fn.endswith('.png'):
        assets[f'assets/sprites/{fn}'] = 'data:image/png;base64,' + b64(open(os.path.join(SP, fn), 'rb').read())

import json
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
# 去掉开发用的模拟器入口和原来的模块入口
html = re.sub(r'<script type="module">.*?</script>\s*', '', html, flags=re.S)
html = html.replace('<!-- 浏览器版入口：和小游戏共用 js/ 下的全部代码，需要用本地服务器打开（见 README） -->',
                    '<!-- 单文件版：由 tools/build-html.py 生成，双击即可游玩 -->')
entry = ('<script>window.__ASSETS = ' + json.dumps(assets) + ';</script>\n'
         '<script type="importmap">' + json.dumps({'imports': imports}) + '</script>\n'
         '<script type="module">import "game:main.js";</script>\n')
old = '<script type="module" src="js/main.js"></script>'
assert html.count(old) == 1, 'index.html 入口变了，请更新打包脚本'
html = html.replace(old, entry.rstrip('\n'))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w', encoding='utf-8').write(html)
print(OUT, f'{os.path.getsize(OUT) / 1024 / 1024:.2f} MB', len(imports), 'modules', len(assets), 'images')
