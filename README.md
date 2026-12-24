# CS Pro DB · Counter-Strike 选手与教练数据库

一个可搜索、可筛选、可离线打开，并可安装为 PWA 的职业 Counter-Strike 资料库。选手主名单来自 **[HLTV.org](https://www.hltv.org/) 的 Active / Retired 选手档案**，并以 **HLTV Hall of Fame** 和 **HLTV Majors / Big events 统计**作为补充；职责数据来自 **[NER0 Positions Database](https://public.tableau.com/app/profile/harry.richards4213/viz/PositionsDatabaseNER0cs/PositionsDatabaseNER0cs)**，教练来自 HLTV 可发现的教练档案；Major、Major MVP、Top20 与队史也合并进同一份本地快照。

![界面预览：Major / Big 赛事参赛筛选视图](preview.png)

## 当前快照

数据快照日期：**2026-12-21**；NER0 职责最后更新：**2026-12-10**。

| 指标 | 数量 |
| --- | ---: |
| 收录选手 | 1252 |
| 其中现役 / 自由人 / 已退役 / 非现役 | 452 / 40 / 443 / 317 |
| HLTV Active / Retired 档案 | 385 / 346 |
| Hall of Fame 成员 | 7（其中 4 位不在 Active / Retired，作为补充档案） |
| Major / Big events 参赛选手 | 1081（其中 517 位为金/银赛事补充档案） |
| 收录教练 | 292 |
| 其中现役教练 / 离任教练 | 156 / 136 |
| 有 NER0 职责数据的选手 | 98 |
| 职责数据暂缺的选手 | 1154 |
| 涉及战队 / 国家与地区 | 2291 / 64 |
| Major 冠军选手 | 81 |
| Major MVP 得主 | 21 |
| HLTV 年度 Top20 选手 | 99 |
| 取得 Major 冠军的教练 | 11 |
| 本地定妆照（选手 + 教练） | 1463 张（1544 人中有 81 人 HLTV 未提供照片） |

> **覆盖口径**：选手是 HLTV `Active` 和 `Retired` 两个档案列表中的条目（385 + 346 = 731），加上 HLTV Hall of Fame 页面中未进入这两个列表的 4 位名人堂补充选手，以及 HLTV Majors / Big events 统计中至少有 1 张地图记录、且不属于前三类的 517 位金/银赛事补充选手（共 1252 位）。它仍不等于 sitemap 中全部历史 / 业余注册玩家，也不包含只参加过中/小型赛事的历史选手。Hall of Fame 页面当前列出 7 位入选者，另外 3 位（markeloff、GeT_RiGhT、f0rest）已在 Retired 档案中；Majors / Big events 统计共有 1081 位参赛选手，其余 564 位已在前述档案中。教练没有公开的总目录，当前范围是从 HLTV 战队页的现任教练、拥有教练档案的选手入口出发，沿教练档案继续可关联发现到的教练档案；Hall of Fame 与赛事补充选手的教练档案也会被纳入。NER0 的 `Roles` 工作表当前只覆盖其中 98 位选手；其余选手的 CT / T、职责定位与 IGL 字段保持为空，界面标注「NER0 职责暂缺」，不会用推测填充。

本次补入示例：**DANK1NG**（HLTV ID 16207，6 张 Major 地图 / 3 张 Big events 地图，档案来源「金/银赛事补充」）。[查看详情截图](dank1ng.png)。

## 功能

- **选手 / 教练双实体切换**：顶部可切换选手与教练；两者都有独立的搜索、筛选、排序、卡片 / 表格视图、详情抽屉与 CSV 导出。
- **搜索**：ID、真实姓名、国籍、现役 / 执教战队、效力 / 执教过的战队、CT / T 职责、Major / Big events 参赛、Major 赛事、Top20 年份等；支持多关键词（空格分隔，AND 关系）。
- **选手筛选**：现役 / 自由人 / 已退役 / 非现役状态、国籍、现役战队、现役战队归属、职责覆盖（有 / 暂无）、CT 职责、T 职责、Major 冠军、Major MVP、Top20、Hall of Fame、Major / Big 赛事参赛、IGL 指挥。
- **教练筛选**：现役 / 离任状态、国籍、现役战队、战队归属、执教 Major 冠军、是否曾有职业选手档案。
- **排序**：综合荣誉（启发式）、Major 冠军数、Major MVP 数、Top20 次数、最佳 Top20 排名、年龄、姓名等。
- **卡片 / 表格视图**：卡片突出照片、状态与荣誉；表格适合横向对比。每页 24 条。
- **选手详情**：定妆照、国籍、状态、档案来源、Hall of Fame 入选年份、Major / Big events 地图数与 Rating、现役战队、CT / T 职责、地图级职责、综合定位、年龄、Major 冠军与 MVP 逐届记录、Top20 年份与名次、完整队史与各队国籍；职责缺失时显示说明框；有教练档案的选手可直接跳转到教练详情。
- **教练详情**：定妆照、国籍、状态、现役战队、Major 冠军 / 出场记录、执教队史与各队国籍；曾是职业选手的教练可跳转到选手详情。
- **导出**：按当前搜索、筛选、排序结果导出选手或教练 CSV（覆盖全部匹配结果，不只是当前页）。
- **数据说明弹窗**：直接查看快照日期、来源链接、覆盖限制、职责缺口与更新方式。
- **响应式**：桌面端侧栏筛选，窄屏折叠为筛选面板；详情抽屉在手机上全屏显示。
- **PWA / 移动端**：可安装到 Android、iPhone / iPad 与桌面；独立窗口运行，应用外壳、选手数据和看过的照片可离线使用。
- **无外部构建依赖**：页面是原生 HTML / CSS / JavaScript，配合标准 `manifest.json` 与 `sw.js`，不需要构建步骤，也不依赖 CDN；双击 `index.html` 即可打开普通版本。

快捷键：`/` 聚焦搜索，`Esc` 关闭详情抽屉或移动端筛选面板。

## 字段与数据口径

### 选手

| 字段 | 数据来源 | 处理方式 |
| --- | --- | --- |
| 游戏 ID | NER0 `Roles.Name`（有职责数据时）/ HLTV 页面昵称 | 作为页面显示 ID；同时保留 HLTV 昵称 |
| 姓名 | HLTV 选手页 `.playerRealname` | 真实姓名 |
| 定妆照 | HLTV 选手页 `playerbodyshot` 图片 | 下载为本地 `assets/players/{id}.webp`；若尚未下载，页面回退到 HLTV 原始图片地址，加载失败则显示首字母占位 |
| 国籍 | HLTV 选手页旗帜 | 保存英文名、旗帜代码和中文名；中文名来自 `Intl.DisplayNames` 加手工覆盖 |
| 现役队伍 / 状态 | HLTV 选手页 Current team；结合 Active / Retired 档案、Hall of Fame 与赛事补充 | 区分现役、自由人、已退役、非现役；替补选手保留 `bench` 标记 |
| Hall of Fame | HLTV Hall of Fame 页面 `/hall-of-fame` | 保存成员标记、入选年份与 Hall of Fame 链接；未进入 Active / Retired 的入选者以 `archive: hall_of_fame` 补充收录，界面显示「名人堂」 |
| Major / Big 赛事参赛 | HLTV 统计页的 `Majors` 与 `Big events` Event type 筛选 | 保存两项筛选下的地图数、Rating 和参赛标记；未进入 Active / Retired / Hall of Fame 的选手以 `archive: event_supplement` 补充收录，界面显示「金/银赛事」 |
| 效力过的队伍 | HLTV 选手页 Teams → Breakdown of teams | 按队伍去重合并期限，附各队国籍；与现役队伍分开标记 |
| CT 方职责 | NER0 `Roles.CT Role` | 保存英文职责与中文展示名，并保存按地图细分的 CT 职责 |
| T 方职责 | NER0 `Roles.T Role` | 保存英文职责与中文展示名，并保存按地图细分的 T 职责 |
| Major 冠军次数及届次 | HLTV 选手页 Major achievements 中名次为 `1st` 的赛事 | 逐项保存赛事、年份、夺冠时队伍；再与 MVP 记录匹配 |
| Major MVP 次数及届次 | HLTV 选手页 MVP 列表 ∩ Major 出场记录 | 按赛事 ID / 名称匹配，保存赛事、年份与当时队伍 |
| HLTV Top20 次数、年份、名次 | HLTV 选手页 Top 20 区块 | 保存年份、名次和 HLTV 原文链接 |

### 教练

| 字段 | 数据来源 | 处理方式 |
| --- | --- | --- |
| 教练 ID / 姓名 | HLTV 教练页 | 昵称与真实姓名 |
| 国籍 / 定妆照 / 年龄 | HLTV 教练页 | 与选手同样的旗帜和图片处理；照片保存在 `assets/coaches/{id}.webp` |
| 状态 / 现役战队 | HLTV 教练页 Current team | 有现役战队为现役教练，否则为离任教练 |
| 执教过的队伍 | HLTV 教练页 Teams → Breakdown of teams | 按队伍去重合并期限，附各队国籍 |
| 执教 Major 荣誉 | HLTV 教练页 Major achievements | 保存全部出场记录与 `1st` 冠军记录 |
| 选手档案关联 | HLTV 教练页中的 player 链接，或同 ID 的选手页 | 若选手在库中，详情内可交叉跳转；否则保留外部链接 |

补充字段：综合定位（如 AWPer、IGL-AWPer）、是否 IGL、年龄、地图级职责、NER0 CT / T 评分、所有 Major 出场记录、档案来源、Hall of Fame 入选年份与链接、Major / Big events 地图数与 Rating、HLTV 页面链接、职责数据最后更新日期。

**注意：**

- NER0 的 CT / T Role 是基于默认站位和回合职责的**归类**，不是官方注册位置；英文原值为 `AWPer`、`Anchor`、`Rotator`、`Mixed`（CT）以及 `AWPer`、`Flex`、`Lurker`、`Spacetaker`（T）。
- 队伍的「国籍 / 地区」取 HLTV 战队页的 team country，不是队伍成员的国籍；FaZe、Vitality 等国际队伍可能标注为 Europe，纯国际组织可能标注为 Other。
- 界面中的「综合荣誉」排序是本地启发式排序，不代表任何官方排名。
- `Major` 指 HLTV 标记为 Major 的赛事；2015 年及更早的 Major 可能没有 "Major" 字样（例如 DreamHack Open Cluj-Napoca 2015），仍按 HLTV 的 Major achievements 计入。
- 职责数据为空不等于选手没有职责；只表示 NER0 的公开 `Roles` 工作表没有该选手的数据。

## 快速开始

1. 用 Edge 或 Chrome 打开 [index.html](index.html)。页面可直接从本地文件打开；本地已下载的照片和旗帜会优先使用，未下载的照片会尝试回退到 HLTV 原始图片地址。
2. 顶部切换到「选手」或「教练」，输入关键词，或在左侧选择筛选条件；选手的 Hall of Fame、Major / Big 赛事参赛与「非现役」状态都可以单独筛选。
3. 点击卡片或表格行查看详情；选手详情内可切换「概览 / 荣誉记录 / 队史履历」，教练详情内可查看概览、执教履历与选手档案。
4. 点击「数据来源」查看快照信息；点击「导出 CSV」保存当前结果。

### 本地文件说明

| 路径 | 说明 |
| --- | --- |
| `index.html` | 页面入口 |
| `assets/app.js` | 前端交互逻辑 |
| `assets/styles.css` | 视觉样式 |
| `assets/players/` | 选手定妆照（WebP） |
| `assets/coaches/` | 教练定妆照（WebP） |
| `assets/flags/` | 本地国家 / 地区旗帜（PNG） |
| `assets/icons/` | PWA 图标与 Apple Touch 图标 |
| `data/players.js` | 页面直接加载的数据脚本（`window.CS_DB = {...}`） |
| `data/players.json` | 同一份快照的 JSON 版本（便于程序处理） |
| `data/metadata.json` | 快照元数据、来源、覆盖说明与计数 |
| `data/players.csv` | 选手 Excel / 表格软件可打开的扁平导出 |
| `data/coaches.csv` | 教练 Excel / 表格软件可打开的扁平导出 |
| `data/cs_players.db` | SQLite 关系数据库 |
| `data/example_queries.sql` | 常用 SQL 查询示例 |
| `scripts/` | 更新、抓取、资源下载与构建脚本 |
| `manifest.json` | PWA 名称、图标、独立窗口与启动页配置 |
| `sw.js` | PWA service worker：缓存应用外壳、数据、旗帜与已查看照片 |
| `.nojekyll` | 让 GitHub Pages 跳过 Jekyll 处理，直接发布静态文件 |
| `preview.png` | 界面预览图 |

## 手机 / PWA

CS Pro DB 已加入 PWA 支持。它有两种使用方式：

1. **普通手机网页**：直接把整个项目文件夹放到静态网站或本地 HTTP 服务上，手机浏览器打开即可使用。
2. **安装为 App**：通过 **HTTPS** 或 **localhost** 打开后，用浏览器菜单安装；安装后独立窗口运行，离线时仍能搜索、筛选和查看已缓存的详情。

PWA 清单使用 `manifest.json`，以兼容 GitHub Pages 等静态托管对文件 MIME 的处理。

### 在电脑上验证 / 安装

PWA 不能从 `file://` 安装或注册离线缓存。先在项目目录运行：

```powershell
python scripts\serve_pwa.py
```

或者使用 PowerShell 包装脚本（会自动寻找 DSH 自带 Python）：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\serve_pwa.ps1
```

然后打开 `http://localhost:8080/`。Edge / Chrome 地址栏会出现安装图标；也可以从菜单选择「应用 → 安装此站点为应用」。

如果只是让同一局域网里的手机浏览页面：

```powershell
python scripts\serve_pwa.py --host 0.0.0.0 --port 8080
```

手机访问 `http://电脑IP:8080/`。普通 HTTP 局域网地址只能浏览，不能安装为 PWA 或注册离线缓存。

### 在手机上真正安装

把整个项目文件夹部署到任意 HTTPS 静态站点（GitHub Pages、Cloudflare Pages、Netlify 等），然后用手机浏览器打开：

- **Android**：Chrome / Edge 菜单 → 「安装应用 / 添加到主屏幕」。
- **iPhone / iPad**：Safari「分享」→ 「添加到主屏幕」。
- **Windows / macOS**：Edge / Chrome 地址栏右侧的安装图标，或菜单 → 「应用 → 安装此站点为应用」。

安装后应用外壳、选手与教练数据、旗帜会缓存；看过的定妆照会按需缓存。首次打开仍需联网加载数据，未看过的照片在离线时会显示首字母占位。当前没有自动下载全部 1463 张照片的按钮，照片会随浏览逐步进入缓存。

重新运行更新脚本后，在线打开已安装的 PWA 会自动拉取新的选手数据；离线时会继续使用上一次缓存，等下次联网再更新。

### 部署到 GitHub Pages

这个项目没有构建步骤，可以直接由 GitHub Pages 从分支根目录发布。仓库根目录必须是 `index.html` 所在目录的内容，不要把整个 `cs-player-db` 文件夹再套一层。不要提交 `cs-player-db.rar`（项目 `.gitignore` 已忽略）和 `.cache/`；保留 `.nojekyll`。

#### 方式一：GitHub Desktop（推荐）

GitHub Desktop 自带 Git，适合直接在图形界面里操作。

1. 安装并登录 [GitHub Desktop](https://desktop.github.com/)。
2. **File → Add Local Repository**，选择本 `cs-player-db` 文件夹；如果提示这不是 Git 仓库，点击 **create a repository**。
3. 确认 `cs-player-db.rar` 没有出现在待提交列表中，提交全部改动。
4. 点击 **Publish repository**，仓库名填 `cs-player-db`，取消勾选 **Keep this code private**。这一步会在 GitHub 上创建 Public 仓库并上传。
5. 打开 GitHub 仓库的 **Settings → Pages → Build and deployment**：
   - Source 选择 **Deploy from a branch**
   - Branch 选择 `main`，目录选择 **/(root)**
   - 点击 **Save**
6. 等 1–2 分钟，访问 GitHub Pages 给出的地址：
   - 仓库名不是 `<username>.github.io`：`https://<username>.github.io/cs-player-db/`
   - 仓库名是 `<username>.github.io`：`https://<username>.github.io/`
7. GitHub Pages 自动提供 HTTPS。用手机打开该地址后，就可以按上方 Android / iPhone / 桌面步骤安装 PWA 并离线使用。

#### 方式二：Git 命令

先在 GitHub 创建一个 **Public 空仓库**（不要勾选 Add a README、.gitignore 或 license），然后在本机安装 Git 并运行：

```powershell
cd C:\Users\win10\Documents\deepseek-harness\default-workspace\cs-player-db
git config --global user.name "<你的名字>"
git config --global user.email "<你的邮箱>"
git init
git branch -M main
git add .
git commit -m "Deploy CS Pro DB PWA"
git remote add origin https://github.com/<你的用户名>/cs-player-db.git
git push -u origin main
```

推送完成后，按上方 **Settings → Pages** 的步骤启用 Pages。

以后更新数据时，重新运行更新脚本后提交并推送 `main` 即可；在线的已安装 PWA 刷新时会拉取新数据。

## 更新数据

### 依赖

- Windows 与 Microsoft Edge
- Python 3.10+，安装依赖：

  ```powershell
  python -m pip install -r scripts\requirements.txt
  ```

- Node.js 22+（使用内置 `WebSocket` 客户端）

在 DeepSeek Harness（DSH）自带运行时存在的情况下，`update.ps1` 会优先使用其内置 Python 和 Node；也可以通过 `-Python` / `-Node` 指定其他路径。

### 运行

在项目目录打开普通 Windows PowerShell，执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\update.ps1
```

脚本会依次：

1. 重新抓取 NER0 Positions Database 的 `Roles` 数据；
2. 启动一个使用独立配置目录的 Edge 窗口，并**等待你在可见窗口中通过 Cloudflare 人机验证**（通常自动完成）；
3. 抓取 HLTV Active / Retired 选手列表与全部选手档案；
4. 抓取 HLTV Hall of Fame 页面，并补充未进入 Active / Retired 的名人堂选手档案；
5. 在 Edge 中打开 HLTV 统计筛选 `Majors` 与 `Big events`，导出所有至少有一张地图记录的选手；
6. 补充抓取不在 Active / Retired / Hall of Fame 中的赛事补充选手档案；
7. 抓取选手 / 教练引用的全部 HLTV 战队页，并发现、抓取教练档案；
8. 补充本地定妆照和旗帜；
9. 重新生成 JSON / JS / CSV / SQLite。

抓取期间请保持 Edge 窗口可见，不要关闭；全部完成后脚本会自动结束该 Edge 实例。完整更新通常需要较长时间（战队页和教练页受来源网站访问频率限制，可能需要数十分钟乃至更久），取决于网络、验证和缓存状态。

常用选项：

```powershell
# 重新下载全部定妆照与旗帜
powershell -ExecutionPolicy Bypass -File .\scripts\update.ps1 -RefreshAssets

# 复用最近 12 小时内已缓存的 HLTV 选手页，以及已存在的战队 / 教练页（中断后继续最有用）
powershell -ExecutionPolicy Bypass -File .\scripts\update.ps1 -UseCache

# 指定 Python / Node / 调试端口
powershell -ExecutionPolicy Bypass -File .\scripts\update.ps1 -Python "C:\Python312\python.exe" -Node "C:\Program Files\nodejs\node.exe" -Port 9337
```

### 更新流程细节

- 运行时缓存位于 `.cache/`（不随项目发布，可随时删除）。其中 `hltv_session.json` 保存浏览器会话 Cookie；不要提交或分享该目录。
- 第一次运行或长时间未运行后，脚本会启动 Edge 并等待 Cloudflare 验证；验证通过后，才会用普通 HTTPS 请求批量读取页面。
- 如果验证在抓取中途失效，脚本会自动重新打开验证页、刷新 Cookie，并从中断处继续。
- 若想快速命令式地分别运行，也可以使用：

  ```powershell
  python scripts\fetch_ner0.py
  node scripts\hltv_session.mjs --port 9337 --out .cache\hltv_session.json
  python scripts\fetch_hltv.py --session .cache\hltv_session.json
  python scripts\fetch_hof.py --session .cache\hltv_session.json
  node scripts\fetch_hltv_events.mjs --port 9337 --out .cache\hltv_event_participants.json
  python scripts\fetch_hltv_event_players.py --session .cache\hltv_session.json
  python scripts\fetch_hltv_extra.py
  python scripts\download_assets.py
  python scripts\build_data.py
  ```

  `fetch_hof.py` 会写入 `.cache/hltv_hall_of_fame.json`，默认只抓取尚未在 `.cache/hltv_players/` 中的 Hall of Fame 选手；已存在的 Active / Retired 档案不会被覆盖，`--refresh` 只会刷新 Hall of Fame 补充档案。`fetch_hltv_events.mjs` 通过浏览器读取 HLTV 的 Majors / Big events 统计并写入 `.cache/hltv_event_participants.json`；`fetch_hltv_event_players.py` 只为其中尚未缓存的选手抓取档案，并用 `archive: event_supplement` 保存，`--refresh` 只刷新赛事补充档案。`fetch_hltv_extra.py` 使用环境变量控制并发和频率（默认已设置为较保守的值）：`TEAM_WORKERS`、`COACH_WORKERS`、`MIN_INTERVAL`、`EXPANSION_ROUNDS`、`HLTV_EXTRA_REFRESH=1`（忽略已有战队 / 教练缓存并重新抓取）。

- 更新期间请遵守来源网站的使用条款和访问频率限制；本项目不提供绕过验证或反爬机制的方案，而是使用真实浏览器完成公开页面的人机验证。

## 数据库结构（SQLite）

`data/cs_players.db` 包含以下表：

| 表 | 内容 |
| --- | --- |
| `players` | 每名选手一行；国籍、状态、现役队伍、职责、荣誉计数、HLTV 链接等 |
| `coaches` | 每名教练一行；国籍、状态、现役队伍、执教 Major 计数、选手档案链接等 |
| `teams` | 选手现役 / 历史队伍与教练执教队伍及归属 |
| `player_teams` | 选手—队伍关系，包含效力时期、是否现役、归属 |
| `major_appearances` | 选手每届 Major 的参赛记录、名次、队伍、是否夺冠、是否 MVP |
| `major_mvps` | 选手 Major MVP 记录 |
| `top20` | HLTV 年度 Top20 年份、名次和原文链接 |
| `map_roles` | 每名选手按地图的 CT / T 职责 |
| `coach_teams` | 教练—队伍关系，包含执教时期、是否现役、归属 |
| `coach_major_appearances` | 教练每届 Major 的执教记录、名次、队伍、是否夺冠 |
| `meta` | 快照日期、职责更新日期、完整元数据 JSON |

`players` 表另有 `hall_of_fame`、`hall_of_fame_year`、`hall_of_fame_url` 三列，以及 `major_event_maps`、`major_event_rating`、`big_event_maps`、`big_event_rating`、`event_participant` 五列；`archive` 为 `hall_of_fame` / `event_supplement` 的记录分别是名人堂补充选手和金/银赛事补充选手。

示例：

```sql
-- Major 冠军且拿过 Major MVP 的选手
SELECT nickname, country_zh, major_count, major_mvp_count, top20_count
FROM players
WHERE major_count > 0 AND major_mvp_count > 0
ORDER BY major_count DESC, major_mvp_count DESC;

-- 某选手的 Major 冠军明细
SELECT m.year, m.event, m.team, m.is_mvp
FROM major_appearances m
JOIN players p ON p.id = m.player_id
WHERE p.nickname = 'ZywOo' AND m.is_win = 1
ORDER BY m.year DESC;

-- 有 Major 冠军的教练
SELECT nickname, country_zh, current_team_name, major_count
FROM coaches
WHERE major_count > 0
ORDER BY major_count DESC, nickname;

-- Hall of Fame 成员
SELECT nickname, country_zh, hall_of_fame_year
FROM players
WHERE hall_of_fame = 1
ORDER BY hall_of_fame_year DESC, nickname;

-- 参加过 HLTV Majors / Big events 的选手
SELECT nickname, country_zh, major_event_maps, big_event_maps, event_participant
FROM players
WHERE event_participant = 1
ORDER BY COALESCE(major_event_maps, 0) + COALESCE(big_event_maps, 0) DESC, nickname;
```

更多查询见 [data/example_queries.sql](data/example_queries.sql)。

## 已知限制

- **选手范围**：快照覆盖 HLTV `Active` + `Retired` 档案（731 人），补充 Hall of Fame 中未进入这两个列表的 4 位选手，以及 Majors / Big events 统计中至少有一张地图记录、且不属于前三类的 517 位金/银赛事补充选手（共 1252 人）。它不是 sitemap 中全部历史 / 业余注册玩家；**只参加过中/小型赛事，或从未在 HLTV 的 Majors / Big events 统计中留下地图记录的历史选手目前不会自动出现**。
- **Hall of Fame 范围**：当前 Hall of Fame 页面列出 2024 与 2025 两届共 7 位入选者；名单随 HLTV 每年公布而增长，更新脚本会自动抓取最新页面。Active / Retired 中已有的 Hall of Fame 成员不会重复收录，只补充成员标记。
- **Major / Big 赛事范围**：使用 HLTV 统计页的 `Majors` 与 `Big events` Event type 筛选，时间 2012-01-01 至抓取日，版本为 CS:GO + CS2，`minMapCount=0`。只要在任一筛选中至少有一张地图记录就计为参赛；当前共 1081 位，其中 517 位作为赛事补充档案。DANK1NG（HLTV ID 16207）在该统计中有 6 张 Major 地图和 3 张 Big events 地图，本次已补入。该口径依赖 HLTV 的事后赛事分级，并不等于选手是否曾进入过 HLTV Top20 或 Major 正赛名单。
- **早期选手的数据完整度**：HeatoN、Potti 等早期 Hall of Fame 选手，以及部分早期赛事补充选手的 HLTV 档案没有现代格式的战队履历 / Major 区块，相应字段会留空；身份、国籍、照片等仍会收录，不会用无法验证的履历强行填充。
- **教练范围**：HLTV 没有公开的教练总目录。当前 292 位教练是能通过「HLTV 战队页现任教练」和「选手档案的教练链接」发现的档案，不保证包含所有历史上出现过的教练；Hall of Fame 与赛事补充选手的教练档案也会被纳入。
- **职责覆盖**：NER0 `Roles` 工作表当前只覆盖 98 / 1252 位选手；其余选手明确标注「职责数据暂缺」。职责数据来自 NER0，本项目不推测、不补造。
- **动态性**：Major 冠军、MVP、Top20、现役战队和教练会持续变化；页面显示的是上次运行更新脚本时的快照，不会自己联网刷新。
- **HLTV 验证**：HLTV 使用 Cloudflare 人机验证。更新脚本需要真实的可见 Edge 窗口；在受限的自动化沙箱中可能无法启动浏览器，请在普通桌面会话中运行更新。
- **访问频率**：HLTV 对批量请求有限流。更新脚本采用保守节奏、缓存与重试；首次完整更新可能很慢，中断后可重跑并从缓存继续。
- **来源变更**：NER0 的 Tableau 公开嵌入接口或 HLTV 的 HTML 结构发生变化时，抓取脚本可能需要相应调整。

## 数据来源与致谢

- NER0 Positions Database — Harry "NER0" Richards：[Tableau Public](https://public.tableau.com/app/profile/harry.richards4213/viz/PositionsDatabaseNER0cs/PositionsDatabaseNER0cs)
- HLTV.org 公开选手、教练与战队页：[https://www.hltv.org/](https://www.hltv.org/)
- HLTV Hall of Fame：[https://www.hltv.org/hall-of-fame](https://www.hltv.org/hall-of-fame)
- HLTV Majors 统计：[https://www.hltv.org/stats/players?matchType=Majors](https://www.hltv.org/stats/players?matchType=Majors)
- HLTV Big events 统计：[https://www.hltv.org/stats/players?matchType=BigEvents](https://www.hltv.org/stats/players?matchType=BigEvents)

本项目与 HLTV、NER0、Tableau 无关联。数据仅用于学习、研究和个人参考；相关名称、图片与数据归各自权利人所有。
