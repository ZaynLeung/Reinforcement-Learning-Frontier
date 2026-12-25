# 强化学习技术图谱

[在线浏览](https://zaynleung.github.io/Reinforcement-Learning-Frontier/knowledge-network/) · [返回资源目录](../README.md)

## 使用方法

直接用浏览器打开 [index.html](index.html) 即可浏览本地图谱；不需要安装依赖、构建、启动服务器或访问 CDN。节点详情里的主题资源链接指向 GitHub，打开链接需要联网。

- 可按中英文关键词（如 `PPO`、`Offline RL` 或 `探索`）搜索，并组合技术分类和关系类型筛选。
- 选择图上节点或主题索引，查看节点说明、资源和相邻关系。边的箭头表示方向；右侧写明是入边还是出边。筛选后，图上只绘制两端都在当前结果里的边；详情仍能通过相邻节点跳出当前搜索或分类。
- 可用 Tab 切换到节点，再按 Enter 或空格选中。小屏幕可横向滚动；底部提供缩放和恢复默认视图。

## 维护与部署

主题文档是资料入口；[图谱数据](graph-data.js) 每个节点对应一个主题章节，不以论文为节点。改动章节时，同步更新节点 `section`、中文名称、英文别名和有方向的关系。边的 `note` 应解释为什么两项技术有关。

从仓库根目录运行 `node scripts/check-docs.cjs` 和 `node knowledge-network/validate.cjs`。安装 Chrome 后，可用 Node.js 22+ 运行 `node --test knowledge-network/browser.test.cjs`；如浏览器不在默认路径，可设 `CHROME_BIN`。[GitHub Actions 工作流](../.github/workflows/knowledge-network.yml) 运行数据校验和浏览器测试，再由 GitHub Pages 发布静态页面；仓库的 Pages 来源应设置为 GitHub Actions。
