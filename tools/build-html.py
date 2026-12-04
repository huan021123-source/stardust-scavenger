"""把整个游戏打包成一个独立的 HTML 文件，双击就能在浏览器里玩（不需要本地服务器）。
用法：python tools/build-html.py [输出路径]      默认输出到 dist/星屑拾荒者.html

做法（不依赖 ES 模块、importmap，兼容性最好）：
- 按依赖顺序把 js/ 下的每个模块包进各自的函数作用域，合成一个普通 <script>
- import { a, b } from './x.js'  →  const { a, b } = __M['x.js'];
  import * as m from './x.js'    →  const m = __M['x.js'];
  export 声明去掉 export 关键字，模块末尾返回带 getter 的导出对象
  （要求：模块之间没有循环依赖、没有 export let，打包时会检查）
- assets/sprites/*.png 内联成 data: URL，loadImage 遇到这些路径时直接用内联数据
"""
import base64, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', '星屑拾荒者.html')
JS = os.path.join(ROOT, 'js')

IMP = re.compile(r"""^import\s*(\{[^}]*\}|\*\s*as\s+[\w$]+)\s*from\s*['"]\./([\w\-]+\.js)['"]\s*;?""", re.M)
EXP = re.compile(r'^export\s+((?:async\s+)?function\*?\s+([\w$]+)|(?:const|let|var|class)\s+([\w$]+))', re.M)

mods = {}
for fn in os.listdir(JS):
    if fn.endswith('.js'):
        mods[fn] = open(os.path.join(JS, fn), encoding='utf-8').read()

def deps(fn):
    return [m.group(2) for m in IMP.finditer(mods[fn])]

order, state = [], {}
def visit(fn, path=()):
    if state.get(fn) == 2: return
    assert state.get(fn) != 1, '模块之间有循环依赖：' + ' → '.join(path + (fn,))
    state[fn] = 1
    for d in deps(fn): visit(d, path + (fn,))
    state[fn] = 2; order.append(fn)
visit('main.js')

def convert(fn, src):
    assert not re.search(r'^export\s+(let|default|\{|\*)', src, re.M), f'{fn}：不支持 export let / default / {{}}'
    assert 'import(' not in src and 'import.meta' not in src, f'{fn}：不支持动态 import'
    def imp(m):
        spec, dep = m.group(1), m.group(2)
        if spec.startswith('*'):
            return f"const {spec.split()[-1]} = __M['{dep}'];"
        names = [p.strip() for p in spec.strip('{}').split(',') if p.strip()]
        return 'const { ' + ', '.join(n.replace(' as ', ': ') for n in names) + f" }} = __M['{dep}'];"
    src = IMP.sub(imp, src)
    assert not re.search(r'^\s*import\s', src, re.M), f'{fn}：还有没处理的 import'
    names = [m.group(2) or m.group(3) for m in EXP.finditer(src)]
    src = EXP.sub(lambda m: m.group(1), src)
    if fn == 'platform.js':                       # 图片走内联数据
        old = 'im.src = src;'
        assert src.count(old) == 1, 'platform.js 的 loadImage 变了，请更新打包脚本'
        src = src.replace(old, 'im.src = (window.__ASSETS && window.__ASSETS[src]) || src;')
    getters = ', '.join(f'get {n}() {{ return {n}; }}' for n in names)
    return f"/* ===== {fn} ===== */\n__M['{fn}'] = (function () {{\n'use strict';\n{src}\nreturn {{ {getters} }};\n}})();\n"

bundle = 'const __M = {};\n' + ''.join(convert(fn, mods[fn]) for fn in order)
bundle = bundle.replace('</script', '<\\/script')

assets = {}
SP = os.path.join(ROOT, 'assets', 'sprites')
for fn in sorted(os.listdir(SP)):
    if fn.endswith('.png'):
        assets[f'assets/sprites/{fn}'] = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(SP, fn), 'rb').read()).decode('ascii')

html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
html = re.sub(r'<script type="module">.*?</script>\s*', '', html, flags=re.S)       # 去掉开发用的模拟器入口
html = html.replace('<!-- 浏览器版入口：和小游戏共用 js/ 下的全部代码，需要用本地服务器打开（见 README） -->',
                    '<!-- 单文件版：由 tools/build-html.py 生成，双击即可游玩 -->')
old = '<script type="module" src="js/main.js"></script>'
assert html.count(old) == 1, 'index.html 入口变了，请更新打包脚本'
entry = ('<script>window.__ASSETS = ' + json.dumps(assets) + ';</script>\n'
         '<script>\n(function () {\n' + bundle + '})();\n</script>')
html = html.replace(old, entry)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w', encoding='utf-8').write(html)
print(OUT, f'{os.path.getsize(OUT) / 1024 / 1024:.2f} MB', len(order), 'modules', len(assets), 'images')
