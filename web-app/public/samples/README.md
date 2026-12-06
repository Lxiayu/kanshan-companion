# 预设阅读材料说明

## 文件

`attention-is-all-you-need.pdf` — 6 页节选，取自 arXiv 公开预印本。

- 论文：*Attention Is All You Need*（Vaswani et al., 2017）
- 来源：https://arxiv.org/abs/1706.03762
- 许可：arXiv 预印本，作者保留版权；此处仅用于比赛演示的本地阅读与划词功能展示，不用于商业分发。

## 用途

对话页左侧 PDF 阅读器在没有用户上传文件时，会加载这份节选作为示例材料，保证评委第一次打开就有内容可读、可划词、可生成引用。

## 替换方式

把你自己的 PDF 放到 `web-app/public/samples/` 并改名为 `attention-is-all-you-need.pdf`，或修改 `PDFReader.jsx` 中的 `presetRes` 路径。
