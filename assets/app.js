/* ==========================================================================
   CS PRO DB — application logic (vanilla JS, no build step)
   Players + coaches edition
   ========================================================================== */
(() => {
  'use strict';

  const DB = window.CS_DB;
  if (!DB || !Array.isArray(DB.players)) {
    document.body.innerHTML = '<div style="padding:48px;font-family:sans-serif;color:#fff;background:#070a0f;min-height:100vh">数据文件未加载：请确认 data/players.js 存在。</div>';
    return;
  }

  const PLAYERS = DB.players;
  const COACHES = Array.isArray(DB.coaches) ? DB.coaches : [];
  const META = DB.meta || {};
  const PAGE_SIZE = 24;

  const STATUS_ZH = { active: '现役', free_agent: '自由人', retired: '已退役', inactive: '非现役', former: '离任' };
  const ARCHIVE_ZH = { active: '现役档案', retired: '退役档案', hall_of_fame: '名人堂补充', event_supplement: '金/银赛事补充' };

  const ROLE_INFO = {
    ct: {
      AWPer: { zh: '狙击手', en: 'AWPer', desc: '以狙击枪控制关键角度、拿首杀和守包点。' },
      Anchor: { zh: '包点锚点', en: 'Anchor', desc: '主要留守包点，负责拖延、换人和最后的防守。' },
      Rotator: { zh: '回防轮转', en: 'Rotator', desc: '在两个包点之间轮转，补位、拿信息和回防。' },
      Mixed: { zh: '混合补位', en: 'Mixed', desc: '根据地图与回合混合承担多个 CT 位置。' },
    },
    t: {
      AWPer: { zh: '狙击手', en: 'AWPer', desc: '用狙击枪打开地图空间、拿首杀或架关键枪线。' },
      Flex: { zh: '灵活补位', en: 'Flex', desc: '根据回合和地图承担不同的进攻职责。' },
      Lurker: { zh: '潜伏自由人', en: 'Lurker', desc: '脱离主攻方向，截后路、拿信息或完成单人残局。' },
      Spacetaker: { zh: '空间占领者', en: 'Spacetaker', desc: '率先占图、突破或为队伍创造进攻空间。' },
    },
  };

  const OVERALL_INFO = {
    'AWPer': { zh: '狙击手', en: 'AWPer' },
    'Closer': { zh: '残局收尾', en: 'Closer' },
    'IGL-AWPer': { zh: '指挥 / 狙击手', en: 'IGL-AWPer' },
    'IGL-Closer': { zh: '指挥 / 残局收尾', en: 'IGL-Closer' },
    'IGL-Opener': { zh: '指挥 / 突破手', en: 'IGL-Opener' },
    'IGL-Support': { zh: '指挥 / 辅助', en: 'IGL-Support' },
    'Opener': { zh: '突破手', en: 'Opener' },
    'Support': { zh: '辅助', en: 'Support' },
  };

  const MAPS = [
    { key: 'Ancient', zh: '远古遗迹' },
    { key: 'Cache', zh: '死城之谜' },
    { key: 'Mirage', zh: '荒漠迷城' },
    { key: 'Anubis', zh: '阿努比斯' },
    { key: 'Inferno', zh: '炼狱小镇' },
    { key: 'Nuke', zh: '核子危机' },
    { key: 'Dust2', zh: '炙热沙城 II' },
  ];

  const PLAYER_STATUS_DEFS = [
    { key: 'all', label: '全部' },
    { key: 'active', label: '现役' },
    { key: 'free_agent', label: '自由人' },
    { key: 'retired', label: '已退役' },
    { key: 'inactive', label: '非现役' },
  ];
  const COACH_STATUS_DEFS = [
    { key: 'all', label: '全部' },
    { key: 'active', label: '现役教练' },
    { key: 'former', label: '离任教练' },
  ];
  const PLAYER_SORT_OPTIONS = [
    ['honor', '综合荣誉'],
    ['majors', 'Major 冠军数'],
    ['mvps', 'Major MVP 数'],
    ['top20count', 'Top20 次数'],
    ['top20best', '最佳 Top20 排名'],
    ['age', '年龄由小到大'],
    ['name', '姓名 A–Z'],
  ];
  const COACH_SORT_OPTIONS = [
    ['honor', '综合荣誉'],
    ['majors', 'Major 冠军（执教）'],
    ['teams', '执教队伍数'],
    ['age', '年龄由小到大'],
    ['name', '姓名 A–Z'],
  ];

  const state = {
    entity: 'players',
    q: '',
    status: 'all',
    country: '',
    team: '',
    teamCountry: '',
    roleCoverage: '',
    ctRole: '',
    tRole: '',
    majorWinner: false,
    majorMvp: false,
    top20: false,
    hallOfFame: false,
    eventParticipant: false,
    igl: false,
    coachMajor: false,
    formerPlayer: false,
    sort: 'honor',
    page: 1,
    view: 'grid',
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    searchInput: $('searchInput'),
    searchClear: $('searchClear'),
    entitySwitch: $('entitySwitch'),
    playerTabCount: $('playerTabCount'),
    coachTabCount: $('coachTabCount'),
    filterToggle: $('filterToggle'),
    filterBadge: $('filterBadge'),
    filters: $('filters'),
    resetFilters: $('resetFilters'),
    emptyReset: $('emptyReset'),
    statusFilter: $('statusFilter'),
    countryFilter: $('countryFilter'),
    countryLabel: $('countryLabel'),
    teamFilter: $('teamFilter'),
    teamCountryFilter: $('teamCountryFilter'),
    roleCoverageGroup: $('roleCoverageGroup'),
    roleCoverageFilter: $('roleCoverageFilter'),
    ctRoleGroup: $('ctRoleGroup'),
    tRoleGroup: $('tRoleGroup'),
    ctRoleFilter: $('ctRoleFilter'),
    tRoleFilter: $('tRoleFilter'),
    honorChecks: $('honorChecks'),
    sortSelect: $('sortSelect'),
    resultsTitle: $('resultsTitle'),
    resultCount: $('resultCount'),
    resultUnit: $('resultUnit'),
    resultSummary: $('resultSummary'),
    activeChips: $('activeChips'),
    playerGrid: $('playerGrid'),
    tableShell: $('tableShell'),
    playerTableHead: $('playerTableHead'),
    playerTableBody: $('playerTableBody'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyText: $('emptyText'),
    pagination: $('pagination'),
    heroStats: $('heroStats'),
    headerSnapshot: $('headerSnapshot'),
    exportBtn: $('exportBtn'),
    reloadBtn: $('reloadBtn'),
    sourceBtn: $('sourceBtn'),
    sourceDialog: $('sourceDialog'),
    sourceCloseBtn: $('sourceCloseBtn'),
    sourceDialogBody: $('sourceDialogBody'),
    installBtn: $('installBtn'),
    installDialog: $('installDialog'),
    installCloseBtn: $('installCloseBtn'),
    drawer: $('playerDrawer'),
    drawerBackdrop: $('drawerBackdrop'),
    drawerInner: $('drawerInner'),
    viewButtons: [...document.querySelectorAll('.view-switch button')],
  };

  let deferredInstallPrompt = null;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESC[char]);
  const order = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'zh-CN', { sensitivity: 'base' });
  const normalizeSearch = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const plainNumber = (value) => String(value ?? '');
  const formatDateLabel = (value) => (value ? String(value).slice(0, 10).replaceAll('-', '.') : '');

  function roleZh(category, code) {
    return ROLE_INFO[category]?.[code]?.zh || code || '—';
  }
  function roleEn(category, code) {
    return ROLE_INFO[category]?.[code]?.en || code || '';
  }
  function overallZh(code) {
    return OVERALL_INFO[code]?.zh || code || '—';
  }
  function overallEn(code) {
    return OVERALL_INFO[code]?.en || code || '';
  }
  function initials(name) {
    const clean = String(name || '?').replace(/[^a-zA-Z0-9]/g, '');
    return (clean.slice(0, 2) || '?').toUpperCase();
  }
  function flagHtml(code, label, cls = '') {
    if (!code) return '<span class="flag-placeholder" aria-hidden="true">·</span>';
    return `<img class="flag ${cls}" src="assets/flags/${encodeURIComponent(String(code).toLowerCase())}.png" alt="${esc(label || code)}" loading="lazy">`;
  }
  function portraitHtml(person, cls = 'portrait') {
    const source = person.photoLocal || person.photo;
    if (source) {
      return `<img class="${cls}" src="${esc(source)}" alt="${esc(person.nickname)}" loading="lazy" data-fallback="${esc(initials(person.nickname))}">`;
    }
    return `<div class="portrait-fallback">${esc(initials(person.nickname))}</div>`;
  }
  function playerStatusLabel(player) {
    if (player.status === 'active') return player.bench ? '现役 · 替补' : '现役';
    return STATUS_ZH[player.status] || player.status || '—';
  }
  function playerStatusClass(player) {
    if (player.status === 'active') return player.bench ? 'benched' : 'active';
    if (player.status === 'inactive') return 'inactive';
    return player.status === 'retired' ? 'retired' : 'free_agent';
  }
  function playerNoTeamLabel(player) {
    if (player.status === 'retired') return '已退役';
    if (player.status === 'inactive') return '非现役';
    return '自由人';
  }
  function eventStatText(maps, rating) {
    if (!(maps > 0)) return '—';
    return `${maps} 张地图${rating != null ? ` · Rating ${esc(rating)}` : ''}`;
  }
  function coachStatusLabel(coach) {
    return coach.status === 'active' ? '现役教练' : '离任教练';
  }
  function coachStatusClass(coach) {
    return coach.status === 'active' ? 'active' : 'former';
  }
  function statusBadgeHtml(entity, item) {
    if (entity === 'coaches') {
      return `<span class="status-badge ${esc(coachStatusClass(item))}">${esc(coachStatusLabel(item))}</span>`;
    }
    return `<span class="status-badge ${esc(playerStatusClass(item))}">${esc(playerStatusLabel(item))}</span>`;
  }
  function countryKey(item) {
    return item.countryCode || item.country || item.countryZh || '';
  }
  function teamCountryKey(team) {
    return team ? (team.countryCode || team.countryZh || team.country || '') : '';
  }
  function teamLineHtml(team, fallbackText, fallbackClass = 'not-team') {
    if (!team) return `<span class="${fallbackClass}">${esc(fallbackText)}</span>`;
    return `${flagHtml(team.countryCode, team.countryZh || team.country, 'team-flag')}
      <strong class="team-name">${esc(team.name)}</strong>
      <span class="team-country">${esc(team.countryZh || team.country || '其他')}</span>`;
  }
  function formatTop20(player) {
    if (!player.top20Count) return '未入选';
    return player.bestTop20Rank ? `最高 #${player.bestTop20Rank}` : '已入选';
  }

  /* ------------------------------------------------------------------------
     Search index + counts
     ------------------------------------------------------------------------ */
  for (const player of PLAYERS) {
    player._search = normalizeSearch([
      player.nickname, player.realName, player.country, player.countryZh, player.countryCode,
      player.status, STATUS_ZH[player.status], player.archive, ARCHIVE_ZH[player.archive],
      player.hallOfFame ? `名人堂 hall of fame hof ${player.hallOfFameYear || ''}` : '',
      player.eventParticipant ? `major big events 金 银 赛事 补充 ${player.majorEventMaps || ''} ${player.bigEventMaps || ''}` : '',
      player.bench ? '替补 benched' : '',
      player.currentTeam?.name, player.currentTeam?.country, player.currentTeam?.countryZh,
      player.coachProfile ? 'coach 教练档案' : '',
      player.roles?.ct, roleZh('ct', player.roles?.ct), roleZh('ct', player.roles?.ct), roleEn('ct', player.roles?.ct),
      player.roles?.t, roleZh('t', player.roles?.t), roleEn('t', player.roles?.t),
      player.roles?.overall, overallZh(player.roles?.overall), overallEn(player.roles?.overall),
      player.roles ? (player.roles.igl ? 'igl 指挥' : '') : '职责数据暂缺 暂无职责 data missing',
      ...player.teams.flatMap((team) => [team.name, team.country, team.countryZh]),
      ...player.majorWins.flatMap((item) => [item.event, item.team]),
      ...player.majorMvps.flatMap((item) => [item.event, item.team]),
      ...player.top20.map((item) => `${item.year} #${item.rank}`),
      player.majorCount ? 'major 冠军 major champion' : '',
      player.majorMvpCount ? 'major mvp 最有价值选手' : '',
      player.top20Count ? 'top20' : '',
    ].join(' '));
  }
  for (const coach of COACHES) {
    coach._search = normalizeSearch([
      coach.nickname, coach.realName, coach.country, coach.countryZh, coach.countryCode,
      coach.status, coachStatusLabel(coach), 'coach 教练',
      coach.currentTeam?.name, coach.currentTeam?.country, coach.currentTeam?.countryZh,
      coach.playerProfile ? 'player 前职业选手 former player 选手档案' : '',
      ...(coach.teamsCoached || []).flatMap((team) => [team.name, team.country, team.countryZh]),
      ...(coach.majorWins || []).map((item) => `${item.event} ${item.team || ''}`),
      ...(coach.majorAppearances || []).map((item) => `${item.event} ${item.team || ''}`),
      coach.majorCount ? 'major 冠军 教练 major winner' : '',
    ].join(' '));
  }

  const counts = {
    players: PLAYERS.length,
    activePlayers: PLAYERS.filter((p) => p.status === 'active').length,
    freeAgents: PLAYERS.filter((p) => p.status === 'free_agent').length,
    retiredPlayers: PLAYERS.filter((p) => p.status === 'retired').length,
    inactivePlayers: PLAYERS.filter((p) => p.status === 'inactive').length,
    hallOfFamePlayers: PLAYERS.filter((p) => p.hallOfFame).length,
    hallOfFameSupplement: PLAYERS.filter((p) => p.archive === 'hall_of_fame').length,
    eventParticipants: PLAYERS.filter((p) => p.eventParticipant).length,
    eventSupplement: PLAYERS.filter((p) => p.archive === 'event_supplement').length,
    coaches: COACHES.length,
    activeCoaches: COACHES.filter((c) => c.status === 'active').length,
    formerCoaches: COACHES.filter((c) => c.status !== 'active').length,
    majorWinners: PLAYERS.filter((p) => (p.majorCount || 0) > 0).length,
    majorMvpPlayers: PLAYERS.filter((p) => (p.majorMvpCount || 0) > 0).length,
    top20Players: PLAYERS.filter((p) => (p.top20Count || 0) > 0).length,
    roleCovered: PLAYERS.filter((p) => Boolean(p.roles)).length,
    roleMissing: PLAYERS.filter((p) => !p.roles).length,
    activeArchive: PLAYERS.filter((p) => p.archive === 'active').length,
    retiredArchive: PLAYERS.filter((p) => p.archive === 'retired').length,
  };

  function currentItems() {
    return state.entity === 'players' ? PLAYERS : COACHES;
  }
  function currentConfig() {
    if (state.entity === 'players') {
      return {
        items: PLAYERS, entity: 'players', itemWord: '选手', unit: '位选手', resultsTitle: '选手名单',
        searchPlaceholder: '搜索选手 ID、姓名、国籍、战队、职责、赛事、名人堂…', searchAria: '搜索选手',
        statusDefs: PLAYER_STATUS_DEFS, sortOptions: PLAYER_SORT_OPTIONS,
        emptyTitle: '没有匹配的选手', emptyText: '换一个关键词，或减少筛选条件试试。',
      };
    }
    return {
      items: COACHES, entity: 'coaches', itemWord: '教练', unit: '位教练', resultsTitle: '教练名单',
      searchPlaceholder: '搜索教练 ID、姓名、国籍、现役战队、执教队伍、赛事…', searchAria: '搜索教练',
      statusDefs: COACH_STATUS_DEFS, sortOptions: COACH_SORT_OPTIONS,
      emptyTitle: '没有匹配的教练', emptyText: '换一个关键词，或减少筛选条件试试。',
    };
  }

  /* ------------------------------------------------------------------------
     Static regions
     ------------------------------------------------------------------------ */
  function renderHeader() {
    const snap = META.generatedAtLabel || formatDateLabel(META.generatedAt);
    els.headerSnapshot.textContent = `数据快照 ${snap} · 选手 ${counts.players} / 教练 ${counts.coaches}`;
  }

  function renderHeroStats() {
    const cards = [
      {
        icon: '#i-grid', label: '收录选手', value: counts.players,
        note: `现役 ${counts.activePlayers} · 自由人 ${counts.freeAgents} · 已退役 ${counts.retiredPlayers}${counts.inactivePlayers ? ` · 非现役 ${counts.inactivePlayers}` : ''}`,
      },
      {
        icon: '#i-medal', label: '教练档案', value: counts.coaches,
        note: `现役教练 ${counts.activeCoaches} · 离任 ${counts.formerCoaches}`,
      },
      { icon: '#i-trophy', label: 'Major 冠军选手', value: counts.majorWinners, note: '至少赢得一届 Major' },
      { icon: '#i-star', label: 'HLTV Top20 选手', value: counts.top20Players, note: '至少入选一次年度 Top20' },
    ];
    els.heroStats.innerHTML = cards.map((card) => `
      <article class="stat-card">
        <div class="stat-label"><svg aria-hidden="true"><use href="${card.icon}"></use></svg>${esc(card.label)}</div>
        <div class="stat-value">${esc(card.value)}<small>位</small></div>
        <div class="stat-note">${esc(card.note)}</div>
      </article>`).join('');
  }

  function renderTabCounts() {
    els.playerTabCount.textContent = String(counts.players);
    els.coachTabCount.textContent = String(counts.coaches);
  }

  function renderSourceDialog() {
    const snap = META.generatedAtLabel || formatDateLabel(META.generatedAt);
    const roleDate = formatDateLabel(META.roleLastUpdate);
    const roleSource = META.roleSource || {};
    const sources = META.sources || {};
    els.sourceDialogBody.innerHTML = `
      <p>本库以 <b>HLTV Active / Retired 档案</b> 为选手主名单，并补充 <b>HLTV Hall of Fame</b> 以及 <b>HLTV Majors / Big events</b> 统计中至少有一张地图记录的选手；教练来自 <b>HLTV 教练档案</b>，再把 <b>NER0 Positions Database</b> 的 CT / T 职责补到能够匹配到的选手身上。没有 NER0 职责的选手会被明确标注为「暂缺」，而不是被排除出数据库。</p>
      <div class="dialog-meta">
        <span>快照日期 ${esc(snap)}</span>
        <span>选手 ${counts.players} 位</span>
        <span>教练 ${counts.coaches} 位</span>
        <span>Hall of Fame ${counts.hallOfFamePlayers} 位（补充 ${counts.hallOfFameSupplement}）</span>
        <span>Major/Big 赛事参赛 ${counts.eventParticipants} 位（补充 ${counts.eventSupplement}）</span>
        <span>NER0 职责覆盖 ${counts.roleCovered} / ${counts.players}</span>
        <span>职责更新 ${esc(roleDate || '—')}</span>
      </div>
      <h3>数据来源</h3>
      <div class="source-grid three">
        <div class="source-card">
          <b>HLTV 选手档案</b>
          <p>Active / Retired 主名单、Hall of Fame 与 Major/Big events 补充名单、姓名、国籍、定妆照、队史、Major 冠军与 MVP、年度 Top20。<br><a href="${esc(sources.hltv || 'https://www.hltv.org/players/archive/active')}" target="_blank" rel="noopener">HLTV Active / Retired 档案 ↗</a> · <a href="${esc(sources.hltvHallOfFame || 'https://www.hltv.org/hall-of-fame')}" target="_blank" rel="noopener">Hall of Fame ↗</a> · <a href="${esc(sources.hltvEventsMajors || 'https://www.hltv.org/stats/players?matchType=Majors')}" target="_blank" rel="noopener">Majors 统计 ↗</a> · <a href="${esc(sources.hltvEventsBig || 'https://www.hltv.org/stats/players?matchType=BigEvents')}" target="_blank" rel="noopener">Big events 统计 ↗</a></p>
        </div>
        <div class="source-card">
          <b>HLTV 教练档案</b>
          <p>教练姓名、国籍、定妆照、现役战队、执教队伍，以及以教练身份获得的 Major 冠军。<br><a href="https://www.hltv.org/team/4608/natus-vincere" target="_blank" rel="noopener">HLTV 战队页入口 ↗</a></p>
        </div>
        <div class="source-card">
          <b>NER0 Positions Database</b>
          <p>CT / T 职责、地图职责、综合定位、IGL 标记与职责评分。<br><a href="${esc(roleSource.url || 'https://public.tableau.com/app/profile/harry.richards4213/viz/PositionsDatabaseNER0cs/PositionsDatabaseNER0cs')}" target="_blank" rel="noopener">Tableau Public 仪表盘 ↗</a></p>
        </div>
      </div>
      <h3>收录口径</h3>
      <ul>
        <li><b>选手</b>：以 HLTV 的 Active 和 Retired 两个选手档案列表为主名单，当前为 Active ${counts.activeArchive} 人、Retired ${counts.retiredArchive} 人；另以 HLTV Hall of Fame 和 HLTV Majors / Big events 统计作为补充名单。当前 Hall of Fame 共 ${counts.hallOfFamePlayers} 位（其中 ${counts.hallOfFameSupplement} 位未进入 Active / Retired），Majors / Big events 参赛选手共 ${counts.eventParticipants} 位（其中 ${counts.eventSupplement} 位为金/银赛事补充档案）。它不是 HLTV sitemap 中全部历史注册玩家（其中包含大量低级别/业余资料）。</li>
        <li><b>教练</b>：HLTV 没有公开的教练总目录。本库从 HLTV 战队页的现任教练入口、以及拥有教练档案的前选手页面出发，沿教练档案继续发现可关联的教练。因此覆盖的是「可发现的 HLTV 教练档案」，不保证包含所有历史上出现过的教练。</li>
        <li><b>职责</b>：NER0 的 <code>Roles</code> 工作表当前覆盖 ${counts.roleCovered} 位选手；其余 ${counts.roleMissing} 位选手的 CT / T 职责、地图职责和 IGL 标记保持为空，并在卡片和详情中标注「职责数据暂缺」。</li>
      </ul>
      <h3>统计口径</h3>
      <ul>
        <li><b>Major 冠军</b>：HLTV 选手页 Major achievements 中最终名次为 <code>1st</code> 的赛事；教练则取教练页 Major 信息中名次为 <code>1st</code> 的赛事。</li>
        <li><b>Major MVP</b>：选手 MVP 记录与 Major 出场记录按赛事 ID / 名称匹配；教练不参与选手 MVP 统计。</li>
        <li><b>HLTV Top20</b>：选手页 Top20 区块，保存年份、名次和原文链接；一名选手可多次入选。</li>
        <li><b>现役战队</b>：HLTV 选手页 / 教练页的 Current team；队伍归属取自对应 HLTV 战队页，国际队伍可能标注为 Europe / Other 等。</li>
        <li><b>Major / Big 赛事参赛</b>：使用 HLTV 统计页的 Event type 筛选 <code>Majors</code> 与 <code>Big events</code>，时间 2012-01-01 至抓取日，<code>minMapCount=0</code>，同时包含 CS:GO 与 CS2；只要在任一筛选中至少有一张地图记录就算参赛。所有满足条件的选手都可被新筛选筛出，其中本次新增的补充档案在卡片上显示「金/银赛事」标记。</li>
        <li><b>名人堂与状态</b>：以 HLTV Hall of Fame 页面为准，补充选手的档案来源标注为「名人堂补充」；选手页明确标记退役的仍显示「已退役」，未标记退役且长期无队的显示「非现役」。部分早期选手的 HLTV 档案没有战队履历 / Major 区块，这些字段会留空，不做推测。</li>
        <li><b>已退役</b>：以 HLTV Retired 档案与选手页的 Retired 标记为准；退休后转任教练的人会以「已退役」作为选手状态，同时单独保留教练档案。</li>
      </ul>
      <h3>覆盖范围与更新</h3>
      <p>快照之外的数据不会自动更新。更新脚本会重新抓取 HLTV Active / Retired 列表、Hall of Fame、Majors / Big events 统计、选手档案、相关战队页和教练档案，再与 NER0 的 Roles 数据合并。更新需要本机安装 Python、Node.js 与 Microsoft Edge；脚本会打开 Edge 完成 HLTV 人机验证，运行期间请保持窗口可见。具体步骤见项目 <code>README.md</code>。</p>
      <h3>使用提示</h3>
      <ul>
        <li>按 <code>/</code> 聚焦搜索，按 <code>Esc</code> 关闭选手 / 教练详情。</li>
        <li>顶部可在「选手」和「教练」之间切换；切换时保留搜索词，筛选条件重置。</li>
        <li>选手卡片和表格会明确区分「有 NER0 职责」与「职责数据暂缺」；筛选「职责数据覆盖」可快速查看这两类。</li>
        <li>选手筛选中的「Hall of Fame 名人堂」可筛选名人堂成员；「非现役」状态可在状态筛选里单独查看。</li>
        <li>选手筛选中的「Major / Big 赛事参赛」可筛选在这两个 HLTV 统计筛选中至少有一张地图记录的选手；「金/银赛事」标记表示本次新增的赛事补充档案。</li>
        <li>「导出 CSV」会导出当前类型下、当前筛选与排序后的全部结果，而不只是当前页。</li>
      </ul>
      <h3>安装为 App</h3>
      <p>通过 HTTPS 或 localhost 访问时，可以把本页安装为 PWA；应用外壳、选手数据和已经看过的照片会离线缓存。Android / 桌面使用浏览器菜单中的「安装应用 / 添加到主屏幕」，iPhone / iPad 使用 Safari 的「分享 → 添加到主屏幕」。直接以 <code>file://</code> 打开 <code>index.html</code> 时不能安装。首次打开仍需联网加载数据。</p>
      <p style="margin-top:16px;color:#5f6d7f;font-size:10px">数据仅用于学习、研究和个人参考。Counter-Strike、HLTV、NER0 Positions Database 及相关名称归各自权利人所有。</p>
    `;
  }

  /* ------------------------------------------------------------------------
     Controls
     ------------------------------------------------------------------------ */
  function countForStatus(items, key) {
    return key === 'all' ? items.length : items.filter((item) => item.status === key).length;
  }

  function renderFilterControls() {
    const cfg = currentConfig();
    const isPlayers = state.entity === 'players';
    const items = cfg.items;

    els.statusFilter.innerHTML = cfg.statusDefs.map((def) => {
      const active = state.status === def.key;
      return `<button type="button" class="${active ? 'active' : ''}" data-status="${esc(def.key)}" aria-pressed="${active}">${esc(def.label)} <small>${countForStatus(items, def.key)}</small></button>`;
    }).join('');

    els.countryLabel.textContent = isPlayers ? '选手国籍' : '教练国籍';
    els.resultsTitle.textContent = cfg.resultsTitle;
    els.resultUnit.textContent = cfg.unit;
    els.searchInput.placeholder = cfg.searchPlaceholder;
    els.searchInput.setAttribute('aria-label', cfg.searchAria);
    els.emptyTitle.textContent = cfg.emptyTitle;
    els.emptyText.textContent = cfg.emptyText;

    const countryMap = new Map();
    for (const item of items) {
      const key = countryKey(item);
      if (!key) continue;
      const entry = countryMap.get(key) || { value: key, label: item.countryZh || item.country || key, count: 0 };
      entry.count += 1;
      countryMap.set(key, entry);
    }
    const sortedCountries = [...countryMap.values()].sort((a, b) => b.count - a.count || order(a.label, b.label));
    els.countryFilter.innerHTML = `<option value="">全部国家 / 地区</option>` + sortedCountries
      .map((item) => `<option value="${esc(item.value)}">${esc(item.label)}（${item.count}）</option>`).join('');

    const teamMap = new Map();
    for (const item of items) {
      const team = item.currentTeam;
      if (!team?.id) continue;
      const entry = teamMap.get(team.id) || { value: team.id, label: team.name, count: 0 };
      entry.count += 1;
      teamMap.set(team.id, entry);
    }
    const sortedTeams = [...teamMap.values()].sort((a, b) => b.count - a.count || order(a.label, b.label));
    els.teamFilter.innerHTML = `<option value="">全部现役战队</option>` + sortedTeams
      .map((item) => `<option value="${esc(item.value)}">${esc(item.label)}（${item.count}）</option>`).join('');

    const teamCountryMap = new Map();
    for (const item of items) {
      const team = item.currentTeam;
      if (!team) continue;
      const key = teamCountryKey(team);
      if (!key) continue;
      const entry = teamCountryMap.get(key) || { value: key, label: team.countryZh || team.country || key, count: 0 };
      entry.count += 1;
      teamCountryMap.set(key, entry);
    }
    const sortedTeamCountries = [...teamCountryMap.values()].sort((a, b) => b.count - a.count || order(a.label, b.label));
    els.teamCountryFilter.innerHTML = `<option value="">全部战队归属</option>` + sortedTeamCountries
      .map((item) => `<option value="${esc(item.value)}">${esc(item.label)}（${item.count}）</option>`).join('');

    els.roleCoverageGroup.hidden = !isPlayers;
    els.ctRoleGroup.hidden = !isPlayers;
    els.tRoleGroup.hidden = !isPlayers;
    if (!isPlayers) {
      els.roleCoverageFilter.value = '';
      els.ctRoleFilter.innerHTML = '';
      els.tRoleFilter.innerHTML = '';
    } else {
      const coverageOptions = [
        ['', '全部选手'],
        ['covered', `有 NER0 职责数据（${counts.roleCovered}）`],
        ['missing', `暂无职责数据（${counts.roleMissing}）`],
      ];
      els.roleCoverageFilter.innerHTML = coverageOptions
        .map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join('');
      for (const [category, target] of [['ct', els.ctRoleFilter], ['t', els.tRoleFilter]]) {
        const roles = [...new Set(PLAYERS.map((p) => p.roles?.[category]).filter(Boolean))];
        roles.sort((a, b) => order(roleZh(category, a), roleZh(category, b)));
        target.innerHTML = roles.map((role) => {
          const count = PLAYERS.filter((p) => p.roles?.[category] === role).length;
          return `<button type="button" class="role-chip-filter" data-category="${esc(category)}" data-role="${esc(role)}" aria-pressed="false" title="${esc(roleZh(category, role))} · ${esc(roleEn(category, role))}">
            <b>${esc(roleZh(category, role))}</b><small>${esc(roleEn(category, role))} · ${count}</small>
          </button>`;
        }).join('');
      }
    }

    if (isPlayers) {
      els.honorChecks.innerHTML = [
        ['majorWinner', 'Major 冠军', '至少赢得一届 Major（选手身份）'],
        ['majorMvp', 'Major MVP', '至少获得一次 Major MVP'],
        ['top20', 'HLTV Top20', '至少入选一次年度 Top20'],
        ['hallOfFame', 'Hall of Fame 名人堂', 'HLTV Hall of Fame 成员，含补充档案'],
        ['eventParticipant', 'Major / Big 赛事参赛', 'HLTV Majors 或 Big events 统计中至少有 1 张地图记录'],
        ['igl', '战队指挥（IGL）', '仅在 NER0 职责数据中标记'],
      ].map(([key, label, hint]) => checkRowHtml(key, label, hint)).join('');
    } else {
      els.honorChecks.innerHTML = [
        ['coachMajor', 'Major 冠军（执教）', '作为教练赢得至少一届 Major'],
        ['formerPlayer', '曾为职业选手', '拥有 HLTV 选手档案'],
      ].map(([key, label, hint]) => checkRowHtml(key, label, hint)).join('');
    }

    els.sortSelect.innerHTML = cfg.sortOptions
      .map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('');
    renderTableHead();
  }

  function checkRowHtml(key, label, hint) {
    return `<label class="check-row">
      <input type="checkbox" data-filter-key="${esc(key)}">
      <span class="checkmark"></span>
      <span class="check-copy"><b>${esc(label)}</b><small>${esc(hint)}</small></span>
    </label>`;
  }

  function renderTableHead() {
    if (state.entity === 'players') {
      els.playerTableHead.innerHTML = `<tr>
        <th>选手</th><th>国籍</th><th>现役战队</th><th>CT 职责</th><th>T 职责</th><th>Major</th><th>MVP</th><th>Top20</th>
      </tr>`;
    } else {
      els.playerTableHead.innerHTML = `<tr>
        <th>教练</th><th>国籍</th><th>现役战队</th><th>执教 Major</th><th>Major 出场</th><th>执教队伍</th><th>前职业选手</th><th>年龄</th>
      </tr>`;
    }
  }

  function syncControls() {
    const cfg = currentConfig();
    els.searchInput.value = state.q;
    els.searchClear.hidden = !state.q;
    const searchKbd = document.querySelector('.search-box kbd');
    if (searchKbd) searchKbd.hidden = Boolean(state.q);

    els.entitySwitch.querySelectorAll('button').forEach((button) => {
      const active = button.dataset.entity === state.entity;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    els.statusFilter.querySelectorAll('button').forEach((button) => {
      const active = button.dataset.status === state.status;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.countryFilter.value = state.country;
    els.teamFilter.value = state.team;
    els.teamCountryFilter.value = state.teamCountry;
    els.roleCoverageFilter.value = state.roleCoverage;
    els.sortSelect.value = state.sort;
    els.honorChecks.querySelectorAll('input[data-filter-key]').forEach((input) => {
      input.checked = Boolean(state[input.dataset.filterKey]);
    });
    document.querySelectorAll('.role-chip-filter').forEach((button) => {
      const category = button.dataset.category;
      const active = category === 'ct' ? button.dataset.role === state.ctRole : button.dataset.role === state.tRole;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    els.viewButtons.forEach((button) => {
      const active = button.dataset.view === state.view;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const count = activeFilterCount();
    els.filterBadge.hidden = count === 0;
    els.filterBadge.textContent = String(count);
    els.filterToggle.setAttribute('aria-expanded', String(els.filters.classList.contains('is-open')));
  }

  /* ------------------------------------------------------------------------
     Filtering / sorting
     ------------------------------------------------------------------------ */
  function searchTerms() {
    return normalizeSearch(state.q).split(/\s+/).filter(Boolean);
  }

  function matches(item) {
    const terms = searchTerms();
    if (terms.some((term) => !item._search.includes(term))) return false;
    if (state.status !== 'all' && item.status !== state.status) return false;
    if (state.country && countryKey(item) !== state.country) return false;
    if (state.team && item.currentTeam?.id !== state.team) return false;
    if (state.teamCountry && teamCountryKey(item.currentTeam) !== state.teamCountry) return false;

    if (state.entity === 'players') {
      if (state.roleCoverage === 'covered' && !item.roles) return false;
      if (state.roleCoverage === 'missing' && item.roles) return false;
      if (state.ctRole && item.roles?.ct !== state.ctRole) return false;
      if (state.tRole && item.roles?.t !== state.tRole) return false;
      if (state.majorWinner && !((item.majorCount || 0) > 0)) return false;
      if (state.majorMvp && !((item.majorMvpCount || 0) > 0)) return false;
      if (state.top20 && !((item.top20Count || 0) > 0)) return false;
      if (state.hallOfFame && !item.hallOfFame) return false;
      if (state.eventParticipant && !item.eventParticipant) return false;
      if (state.igl && !item.roles?.igl) return false;
    } else {
      if (state.coachMajor && !((item.majorCount || 0) > 0)) return false;
      if (state.formerPlayer && !item.playerProfile) return false;
    }
    return true;
  }

  function playerHonorScore(player) {
    return (
      (player.majorCount || 0) * 30 +
      (player.majorMvpCount || 0) * 20 +
      (player.top20Count || 0) * 4 +
      (player.bestTop20Rank ? Math.max(0, 21 - player.bestTop20Rank) : 0) +
      (player.top20Count ? 3 : 0)
    );
  }
  function coachHonorScore(coach) {
    return (
      (coach.majorCount || 0) * 30 +
      (coach.teamsCoachedCount || 0) * 3 +
      (coach.majorAppearancesCount || 0) +
      (coach.status === 'active' ? 8 : 0) +
      (coach.playerProfile ? 4 : 0)
    );
  }

  const SORTERS = {
    players: {
      honor: (a, b) => playerHonorScore(b) - playerHonorScore(a) || (a.bestTop20Rank || 99) - (b.bestTop20Rank || 99) || order(a.nickname, b.nickname),
      majors: (a, b) => (b.majorCount - a.majorCount) || (b.majorMvpCount - a.majorMvpCount) || playerHonorScore(b) - playerHonorScore(a) || order(a.nickname, b.nickname),
      mvps: (a, b) => (b.majorMvpCount - a.majorMvpCount) || (b.majorCount - a.majorCount) || playerHonorScore(b) - playerHonorScore(a) || order(a.nickname, b.nickname),
      top20count: (a, b) => (b.top20Count - a.top20Count) || (a.bestTop20Rank || 99) - (b.bestTop20Rank || 99) || order(a.nickname, b.nickname),
      top20best: (a, b) => (a.bestTop20Rank || 99) - (b.bestTop20Rank || 99) || (b.top20Count - a.top20Count) || order(a.nickname, b.nickname),
      age: (a, b) => (a.age ?? 999) - (b.age ?? 999) || playerHonorScore(b) - playerHonorScore(a) || order(a.nickname, b.nickname),
      name: (a, b) => order(a.nickname, b.nickname),
    },
    coaches: {
      honor: (a, b) => coachHonorScore(b) - coachHonorScore(a) || (b.majorCount - a.majorCount) || order(a.nickname, b.nickname),
      majors: (a, b) => (b.majorCount - a.majorCount) || coachHonorScore(b) - coachHonorScore(a) || order(a.nickname, b.nickname),
      teams: (a, b) => (b.teamsCoachedCount - a.teamsCoachedCount) || (b.majorCount - a.majorCount) || order(a.nickname, b.nickname),
      age: (a, b) => (a.age ?? 999) - (b.age ?? 999) || coachHonorScore(b) - coachHonorScore(a) || order(a.nickname, b.nickname),
      name: (a, b) => order(a.nickname, b.nickname),
    },
  };

  function filteredSorted() {
    const items = currentItems().filter(matches);
    const sorter = (SORTERS[state.entity] || {})[state.sort] || SORTERS[state.entity].honor;
    return items.sort(sorter);
  }

  function activeFilterCount() {
    const common = [
      state.status !== 'all', Boolean(state.country), Boolean(state.team), Boolean(state.teamCountry),
    ].filter(Boolean).length;
    if (state.entity === 'players') {
      return common + [
        Boolean(state.roleCoverage), Boolean(state.ctRole), Boolean(state.tRole),
        state.majorWinner, state.majorMvp, state.top20, state.hallOfFame, state.eventParticipant, state.igl,
      ].filter(Boolean).length;
    }
    return common + [state.coachMajor, state.formerPlayer].filter(Boolean).length;
  }

  function findItemByCountry(key) {
    return currentItems().find((item) => countryKey(item) === key);
  }
  function findItemByTeam(teamId) {
    return currentItems().find((item) => item.currentTeam?.id === teamId);
  }
  function findItemByTeamCountry(key) {
    return currentItems().find((item) => teamCountryKey(item.currentTeam) === key);
  }
  function statusLabelFor(key) {
    if (state.entity === 'players') return key === 'active' ? '现役' : (STATUS_ZH[key] || key);
    return key === 'active' ? '现役教练' : '离任教练';
  }

  function filterChips() {
    const chips = [];
    const add = (key, label, value) => chips.push({ key, label, value });
    if (state.q) add('q', '搜索', state.q);
    if (state.status !== 'all') add('status', '状态', statusLabelFor(state.status));
    if (state.country) {
      const item = findItemByCountry(state.country);
      add('country', state.entity === 'players' ? '国籍' : '国籍', item?.countryZh || item?.country || state.country);
    }
    if (state.team) {
      const item = findItemByTeam(state.team);
      add('team', '现役战队', item?.currentTeam?.name || state.team);
    }
    if (state.teamCountry) {
      const item = findItemByTeamCountry(state.teamCountry);
      add('teamCountry', '战队归属', item?.currentTeam?.countryZh || item?.currentTeam?.country || state.teamCountry);
    }
    if (state.entity === 'players') {
      if (state.roleCoverage) add('roleCoverage', '职责数据', state.roleCoverage === 'covered' ? '有 NER0 职责' : '暂无职责');
      if (state.ctRole) add('ctRole', 'CT 职责', roleZh('ct', state.ctRole));
      if (state.tRole) add('tRole', 'T 职责', roleZh('t', state.tRole));
      if (state.majorWinner) add('majorWinner', '荣誉', 'Major 冠军');
      if (state.majorMvp) add('majorMvp', '荣誉', 'Major MVP');
      if (state.top20) add('top20', '荣誉', 'HLTV Top20');
      if (state.hallOfFame) add('hallOfFame', '荣誉', 'Hall of Fame');
      if (state.eventParticipant) add('eventParticipant', '履历', 'Major / Big 赛事');
      if (state.igl) add('igl', '身份', 'IGL 指挥');
    } else {
      if (state.coachMajor) add('coachMajor', '荣誉', 'Major 冠军（执教）');
      if (state.formerPlayer) add('formerPlayer', '身份', '曾为职业选手');
    }
    return chips;
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */
  function roleChipRowPlayer(player) {
    const chips = [];
    if (player.roles) {
      if (player.roles.ct) chips.push(`<span class="role-chip ct"><b>CT</b>${esc(roleZh('ct', player.roles.ct))}</span>`);
      if (player.roles.t) chips.push(`<span class="role-chip t"><b>T</b>${esc(roleZh('t', player.roles.t))}</span>`);
      if (player.roles.igl) chips.push('<span class="role-chip igl">IGL</span>');
    } else {
      chips.push('<span class="role-chip missing">NER0 职责暂缺</span>');
    }
    if (player.hallOfFame) chips.push('<span class="role-chip hof">名人堂</span>');
    if (player.archive === 'event_supplement') chips.push('<span class="role-chip event">金/银赛事</span>');
    if (player.coachProfile) chips.push('<span class="role-chip coach">兼教练</span>');
    return chips.join('');
  }

  function coachRoleChipRow(coach) {
    return [
      '<span class="role-chip coach">教练</span>',
      coach.playerProfile ? '<span class="role-chip former">前职业选手</span>' : '',
    ].join('');
  }

  function playerCardHtml(player, index) {
    const team = player.currentTeam;
    const teamLine = teamLineHtml(
      team,
      player.status === 'retired' ? '已退役' : player.status === 'inactive' ? '非现役 · 暂无现役战队' : '自由人 · 暂无现役战队',
      'not-team',
    );
    return `
      <article class="player-card" tabindex="0" role="button" data-person-id="${esc(player.id)}" data-person-type="player" aria-label="查看 ${esc(player.nickname)} 的详细资料" style="--i:${index};">
        <div class="card-top">
          <span class="country-badge">${flagHtml(player.countryCode, player.countryZh || player.country)}${esc(player.countryZh || player.country || '')}</span>
          ${statusBadgeHtml('players', player)}
        </div>
        <div class="portrait-stage">
          <div class="portrait-wrap">${portraitHtml(player)}</div>
        </div>
        <div class="card-body">
          <div class="player-name-row"><h3 class="player-name">${esc(player.nickname)}</h3></div>
          <p class="player-realname">${esc(player.realName || '—')}</p>
          <div class="team-line">${teamLine}</div>
          <div class="role-row">${roleChipRowPlayer(player)}</div>
          <div class="card-honors" aria-label="荣誉统计">
            <span class="honor-pill gold ${player.majorCount ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-trophy"></use></svg>Major ×${player.majorCount || 0}</span>
            <span class="honor-divider"></span>
            <span class="honor-pill mvp ${player.majorMvpCount ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-medal"></use></svg>MVP ×${player.majorMvpCount || 0}</span>
            <span class="honor-divider"></span>
            <span class="honor-pill top20 ${player.top20Count ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-star"></use></svg>Top20 ×${player.top20Count || 0}</span>
          </div>
        </div>
      </article>`;
  }

  function coachCardHtml(coach, index) {
    const team = coach.currentTeam;
    const teamLine = teamLineHtml(team, '离任 · 暂无现役队伍', 'not-team');
    return `
      <article class="player-card coach-card" tabindex="0" role="button" data-person-id="${esc(coach.id)}" data-person-type="coach" aria-label="查看教练 ${esc(coach.nickname)} 的详细资料" style="--i:${index};">
        <div class="card-top">
          <span class="country-badge">${flagHtml(coach.countryCode, coach.countryZh || coach.country)}${esc(coach.countryZh || coach.country || '')}</span>
          ${statusBadgeHtml('coaches', coach)}
        </div>
        <div class="portrait-stage">
          <div class="portrait-wrap">${portraitHtml(coach)}</div>
        </div>
        <div class="card-body">
          <div class="player-name-row"><h3 class="player-name">${esc(coach.nickname)}</h3></div>
          <p class="player-realname">${esc(coach.realName || '—')}</p>
          <div class="team-line">${teamLine}</div>
          <div class="role-row">${coachRoleChipRow(coach)}</div>
          <div class="card-honors" aria-label="教练荣誉统计">
            <span class="honor-pill gold ${coach.majorCount ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-trophy"></use></svg>Major ×${coach.majorCount || 0}</span>
            <span class="honor-divider"></span>
            <span class="honor-pill top20 ${coach.teamsCoachedCount ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-grid"></use></svg>球队 ×${coach.teamsCoachedCount || 0}</span>
            <span class="honor-divider"></span>
            <span class="honor-pill mvp ${coach.majorAppearancesCount ? '' : 'dim'}"><svg aria-hidden="true"><use href="#i-medal"></use></svg>出场 ×${coach.majorAppearancesCount || 0}</span>
          </div>
        </div>
      </article>`;
  }

  function playerTableRowHtml(player) {
    const team = player.currentTeam;
    const teamCell = team
      ? `<div class="table-team">${esc(team.name)}<span>${flagHtml(team.countryCode, team.countryZh || team.country, 'team-flag')} ${esc(team.countryZh || team.country || '其他')}</span></div>`
      : `<span class="table-empty">${playerNoTeamLabel(player)}</span>`;
    const majorTitle = player.majorWins.map((item) => item.event).join(' / ');
    const mvpTitle = player.majorMvps.map((item) => item.event).join(' / ');
    const roleCell = (category) => {
      const code = player.roles?.[category];
      if (!code) return '<span class="table-role missing">暂缺</span>';
      return `<span class="table-role ${category}">${esc(roleZh(category, code))}</span>`;
    };
    return `
      <tr tabindex="0" data-person-id="${esc(player.id)}" data-person-type="player" aria-label="查看 ${esc(player.nickname)} 的详细资料">
        <td><div class="table-player">
          <span class="table-avatar">${(player.photoLocal || player.photo) ? `<img src="${esc(player.photoLocal || player.photo)}" alt="${esc(player.nickname)}" loading="lazy" data-fallback="${esc(initials(player.nickname))}">` : esc(initials(player.nickname))}</span>
          <div><strong>${esc(player.nickname)}</strong>${player.hallOfFame ? '<span class="table-hof">HoF</span>' : ''}${player.archive === 'event_supplement' ? '<span class="table-event">金/银</span>' : ''}<small>${esc(player.realName || '—')}</small></div>
        </div></td>
        <td>${flagHtml(player.countryCode, player.countryZh || player.country)} ${esc(player.countryZh || player.country || '—')}</td>
        <td>${teamCell}</td>
        <td>${roleCell('ct')}</td>
        <td>${roleCell('t')}</td>
        <td title="${esc(majorTitle)}"><span class="table-numeric">${player.majorCount || 0}</span></td>
        <td title="${esc(mvpTitle)}"><span class="table-numeric">${player.majorMvpCount || 0}</span></td>
        <td><span class="table-numeric">${player.top20Count || 0}</span> <small>${esc(player.top20Count ? `最高 #${player.bestTop20Rank || '—'}` : '未入选')}</small></td>
      </tr>`;
  }

  function coachTableRowHtml(coach) {
    const team = coach.currentTeam;
    const teamCell = team
      ? `<div class="table-team">${esc(team.name)}<span>${flagHtml(team.countryCode, team.countryZh || team.country, 'team-flag')} ${esc(team.countryZh || team.country || '其他')}</span></div>`
      : `<span class="table-empty">离任</span>`;
    return `
      <tr tabindex="0" data-person-id="${esc(coach.id)}" data-person-type="coach" aria-label="查看教练 ${esc(coach.nickname)} 的详细资料">
        <td><div class="table-player">
          <span class="table-avatar">${(coach.photoLocal || coach.photo) ? `<img src="${esc(coach.photoLocal || coach.photo)}" alt="${esc(coach.nickname)}" loading="lazy" data-fallback="${esc(initials(coach.nickname))}">` : esc(initials(coach.nickname))}</span>
          <div><strong>${esc(coach.nickname)}</strong><small>${esc(coach.realName || '—')}</small></div>
        </div></td>
        <td>${flagHtml(coach.countryCode, coach.countryZh || coach.country)} ${esc(coach.countryZh || coach.country || '—')}</td>
        <td>${teamCell}</td>
        <td><span class="table-numeric">${coach.majorCount || 0}</span></td>
        <td><span class="table-numeric">${coach.majorAppearancesCount || 0}</span></td>
        <td><span class="table-numeric">${coach.teamsCoachedCount || 0}</span></td>
        <td>${coach.playerProfile ? '是' : '否'}</td>
        <td>${coach.age ? `${coach.age} 岁` : '—'}</td>
      </tr>`;
  }

  function pageNumbers(totalPages, current) {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages = [1];
    if (current > 4) pages.push('…');
    const start = Math.max(2, current - 1);
    const end = Math.min(totalPages - 1, current + 1);
    for (let page = start; page <= end; page += 1) pages.push(page);
    if (current < totalPages - 3) pages.push('…');
    pages.push(totalPages);
    return pages;
  }

  function renderPagination(total, pageCount) {
    if (total === 0 || pageCount <= 1) {
      els.pagination.innerHTML = '';
      return;
    }
    const buttons = [`<button class="page-btn" type="button" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''} aria-label="上一页"><svg><use href="#i-chevron-left"></use></svg></button>`];
    for (const item of pageNumbers(pageCount, state.page)) {
      if (item === '…') buttons.push('<span class="page-ellipsis">…</span>');
      else buttons.push(`<button class="page-btn ${item === state.page ? 'active' : ''}" type="button" data-page="${item}" ${item === state.page ? 'aria-current="page"' : ''} aria-label="第 ${item} 页">${item}</button>`);
    }
    buttons.push(`<button class="page-btn" type="button" data-page="${state.page + 1}" ${state.page >= pageCount ? 'disabled' : ''} aria-label="下一页"><svg><use href="#i-chevron-right"></use></svg></button>`);
    els.pagination.innerHTML = buttons.join('');
  }

  function render(options = {}) {
    const cfg = currentConfig();
    const filtered = filteredSorted();
    const total = filtered.length;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), pageCount);
    const startIndex = (state.page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIndex, startIndex + PAGE_SIZE);
    const endIndex = startIndex + pageItems.length;

    els.emptyState.classList.toggle('hidden', total !== 0);
    els.pagination.hidden = total === 0;
    els.playerGrid.classList.toggle('hidden', total === 0 || state.view !== 'grid');
    els.tableShell.classList.toggle('hidden', total === 0 || state.view !== 'table');

    els.resultCount.textContent = String(total);
    els.resultUnit.textContent = cfg.unit;
    els.resultSummary.textContent = total === 0 ? '' : `· 显示第 ${startIndex + 1}–${endIndex} 位`;

    if (total === 0) {
      els.playerGrid.innerHTML = '';
      els.playerTableBody.innerHTML = '';
    } else if (state.view === 'grid') {
      els.playerGrid.innerHTML = state.entity === 'players'
        ? pageItems.map(playerCardHtml).join('')
        : pageItems.map(coachCardHtml).join('');
    } else {
      els.playerTableBody.innerHTML = state.entity === 'players'
        ? pageItems.map(playerTableRowHtml).join('')
        : pageItems.map(coachTableRowHtml).join('');
    }

    const chips = filterChips();
    els.activeChips.innerHTML = chips.length
      ? chips.map((chip) => `<span class="active-chip">${esc(chip.label)}<b>${esc(chip.value)}</b><button type="button" data-remove="${esc(chip.key)}" aria-label="移除${esc(chip.label)}筛选"><svg><use href="#i-close"></use></svg></button></span>`).join('') +
        `<button type="button" class="active-chip clear-chip" data-clear-all="true">清除全部</button>`
      : '';

    renderPagination(total, pageCount);
    syncControls();

    if (options.scroll === true && typeof window !== 'undefined' && window.innerWidth < 980) {
      document.querySelector('.results-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ------------------------------------------------------------------------
     Export
     ------------------------------------------------------------------------ */
  function csvCell(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function downloadCsv(filename, headers, lines) {
    const rows = [headers.map(csvCell).join(','), ...lines.map((line) => line.map(csvCell).join(','))];
    const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportCsv() {
    const rows = filteredSorted();
    const stamp = String(META.generatedAtLabel || formatDateLabel(META.generatedAt) || 'export').replace(/[^\d]/g, '');
    if (state.entity === 'players') {
      const headers = [
        '游戏ID', '姓名', '国籍', '国籍代码', '状态', '档案', '现役战队', '现役战队国家/地区',
        'CT方职责', 'T方职责', '综合定位', 'IGL', '职责数据覆盖', '年龄',
        'Major冠军次数', 'Major冠军赛事', 'Major MVP次数', 'Major MVP赛事',
        'HLTV Top20次数', 'Top20年份与名次', '效力过的队伍', 'HLTV链接', '职责数据更新',
        'Hall of Fame', 'Hall of Fame 年份',
        'Major/Big 赛事参赛', 'Major 赛事地图', 'Major 赛事 Rating', 'Big events 地图', 'Big events Rating',
      ];
      const lines = rows.map((p) => [
        p.nickname, p.realName, p.countryZh || p.country, p.countryCode, playerStatusLabel(p),
        ARCHIVE_ZH[p.archive] || p.archive, p.currentTeam?.name || playerNoTeamLabel(p),
        p.currentTeam ? (p.currentTeam.countryZh || p.currentTeam.country || '') : '',
        p.roles ? roleZh('ct', p.roles.ct) : '暂无', p.roles ? roleZh('t', p.roles.t) : '暂无',
        p.roles ? overallZh(p.roles.overall) : '暂无',
        p.roles ? (p.roles.igl ? '是' : '否') : '暂无',
        p.roles ? 'NER0 已覆盖' : '暂无职责数据',
        p.age ?? '', p.majorCount || 0,
        p.majorWins.map((item) => `${item.year || ''} ${item.event}${item.mvp ? ' [MVP]' : ''}`.trim()).join(' | '),
        p.majorMvpCount || 0,
        p.majorMvps.map((item) => `${item.year || ''} ${item.event}`.trim()).join(' | '),
        p.top20Count || 0,
        p.top20.map((item) => `${item.year} #${item.rank}`).join(' | '),
        p.teams.map((team) => `${team.name} (${team.countryZh || team.country || '其他'})`).join(' | '),
        p.hltvUrl || '', p.lastUpdate || '',
        p.hallOfFame ? '是' : '否', p.hallOfFameYear || '',
        p.eventParticipant ? '是' : '否', p.majorEventMaps || '',
        p.majorEventRating ?? '', p.bigEventMaps || '', p.bigEventRating ?? '',
      ]);
      downloadCsv(`cs_players_${stamp}.csv`, headers, lines);
    } else {
      const headers = [
        '教练ID', '姓名', '国籍', '国籍代码', '状态', '现役战队', '现役战队国家/地区',
        '执教Major冠军次数', '执教Major冠军赛事', '执教Major出场次数', '执教队伍数',
        '执教过的队伍', '前职业选手', '选手档案链接', 'HLTV教练页',
      ];
      const lines = rows.map((c) => [
        c.nickname, c.realName, c.countryZh || c.country, c.countryCode, coachStatusLabel(c),
        c.currentTeam?.name || '离任', c.currentTeam ? (c.currentTeam.countryZh || c.currentTeam.country || '') : '',
        c.majorCount || 0, c.majorWins.map((item) => `${item.year || ''} ${item.event}`.trim()).join(' | '),
        c.majorAppearancesCount || 0, c.teamsCoachedCount || 0,
        (c.teamsCoached || []).map((team) => `${team.name} (${team.countryZh || team.country || '其他'})`).join(' | '),
        c.playerProfile ? '是' : '否', c.playerProfile?.url || '', c.hltvUrl || '',
      ]);
      downloadCsv(`cs_coaches_${stamp}.csv`, headers, lines);
    }
    const span = els.exportBtn.querySelector('span');
    const original = span?.textContent;
    if (span) {
      span.textContent = `已导出 ${rows.length} 位`;
      setTimeout(() => { if (original) span.textContent = original; }, 1700);
    }
  }

  /* ------------------------------------------------------------------------
     Drawers
     ------------------------------------------------------------------------ */
  let lastFocused = null;
  let drawerTimer = null;

  function rolePanelHtml(side, code) {
    if (!code) return '';
    const info = ROLE_INFO[side]?.[code] || { zh: code, en: code, desc: '' };
    return `
      <div class="role-panel ${side}">
        <div class="side">${side === 'ct' ? 'CT SIDE · 防守端' : 'T SIDE · 进攻端'}</div>
        <div class="role-main">${esc(info.zh)}</div>
        <div class="role-zh">${side === 'ct' ? 'CT 方职责' : 'T 方职责'}</div>
        <div class="role-en">${esc(info.en)}</div>
        <p class="role-desc">${esc(info.desc)}</p>
      </div>`;
  }

  function honorRowHtml(item, type) {
    const team = item.team ? `<span class="honor-tag team">${esc(item.team)}</span>` : '';
    const right = type === 'major'
      ? `${item.mvp ? '<span class="honor-tag mvp">MVP</span>' : team}`
      : team;
    return `
      <div class="honor-event ${type === 'major' ? 'win' : 'mvp-row'}">
        <span class="honor-year">${esc(item.year || '—')}</span>
        <div class="honor-main">
          <strong>${esc(item.event)}</strong>
          <small>${type === 'major' ? (item.team ? `${item.team} · Major 冠军` : 'Major 冠军') : (item.team ? `${item.team} · Major MVP` : 'Major MVP')}</small>
        </div>
        ${right || ''}
      </div>`;
  }

  function top20RowHtml(item) {
    return `
      <div class="honor-event top20-row">
        <span class="honor-year">${esc(item.year)}</span>
        <div class="honor-main"><strong>HLTV 年度 Top20</strong><small>年度最佳选手排名</small></div>
        <span class="honor-tag rank">#${esc(item.rank)}</span>
      </div>`;
  }

  function teamsTimelineHtml(teams, emptyText) {
    if (!teams || !teams.length) return `<div class="inline-empty">${esc(emptyText)}</div>`;
    return teams.map((item) => `
      <div class="history-item ${item.current ? 'current' : ''}">
        <span class="history-marker" aria-hidden="true"></span>
        <div class="history-main">
          <strong>${esc(item.name)}</strong>
          <small>${esc((item.periods || []).join(' / ') || '—')}</small>
          <span class="history-country">${flagHtml(item.countryCode, item.countryZh || item.country)} ${esc(item.countryZh || item.country || '其他')}</span>
        </div>
        ${item.current ? '<span class="history-current-tag">现役</span>' : ''}
      </div>`).join('');
  }

  function playerOverviewHtml(player) {
    const roles = player.roles;
    const missingBox = `<div class="role-missing-box">
      <svg aria-hidden="true"><use href="#i-info"></use></svg>
      <div><b>NER0 职责数据暂缺</b><p>NER0 Positions Database 目前只覆盖 ${counts.roleCovered} 位选手。这位选手的 CT / T 职责、地图职责与 IGL 标记暂无可靠来源，因此保持为空；Major、Top20、战队与荣誉仍来自 HLTV。</p></div>
    </div>`;

    const roleSection = roles ? `
      <div class="drawer-section">
        <div class="section-head"><svg aria-hidden="true"><use href="#i-info"></use></svg><h3>职责与定位</h3><small>NER0 · ${esc(formatDateLabel(player.lastUpdate))}</small></div>
        <div class="role-panels">
          ${rolePanelHtml('ct', roles.ct)}
          ${rolePanelHtml('t', roles.t)}
        </div>
        <div class="detail-line">
          <span class="detail-tag">综合定位 <b>${esc(overallZh(roles.overall))}</b></span>
          ${roles.igl ? '<span class="detail-tag">队内角色 <b>指挥（IGL）</b></span>' : ''}
          ${roles.ctScore != null ? `<span class="detail-tag">CT 职责评分 <b>${esc(Number(roles.ctScore).toFixed(2))}</b></span>` : ''}
          ${roles.tScore != null ? `<span class="detail-tag">T 职责评分 <b>${esc(Number(roles.tScore).toFixed(2))}</b></span>` : ''}
        </div>
      </div>
      <div class="drawer-section">
        <div class="section-head"><svg aria-hidden="true"><use href="#i-grid"></use></svg><h3>按地图职责</h3><small>CT / T 两侧</small></div>
        <table class="map-table">
          <thead><tr><th>地图</th><th>CT 方</th><th>T 方</th></tr></thead>
          <tbody>${MAPS.map((map) => {
            const value = roles.mapRoles?.[map.key] || {};
            const ct = value.ct ? `<span class="map-role ct">${esc(roleZh('ct', value.ct))}</span>` : '<span class="map-role none">—</span>';
            const t = value.t ? `<span class="map-role t">${esc(roleZh('t', value.t))}</span>` : '<span class="map-role none">—</span>';
            return `<tr><td><div class="map-name">${esc(map.zh)}<small>${esc(map.key)}</small></div></td><td>${ct}</td><td>${t}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </div>` : `<div class="drawer-section">
        <div class="section-head"><svg aria-hidden="true"><use href="#i-info"></use></svg><h3>职责与定位</h3><small>NER0 · 暂无数据</small></div>
        ${missingBox}
      </div>`;

    const statusText = player.status === 'retired' && player.retiredOn
      ? `已退役（${player.retiredOn}）`
      : playerStatusLabel(player);
    return `
      ${roleSection}
      <div class="drawer-section">
        <div class="section-head"><svg aria-hidden="true"><use href="#i-info"></use></svg><h3>基本信息</h3></div>
        <div class="info-list">
          <div class="info-cell"><span>国籍</span><b>${esc(player.countryZh || player.country || '—')}</b></div>
          <div class="info-cell"><span>年龄</span><b>${esc(player.age ? `${player.age} 岁` : '—')}</b></div>
          <div class="info-cell"><span>状态</span><b>${esc(statusText)}</b></div>
          <div class="info-cell"><span>档案来源</span><b>${esc(ARCHIVE_ZH[player.archive] || player.archive || '—')}</b></div>
          <div class="info-cell"><span>Hall of Fame</span><b>${player.hallOfFame ? esc(player.hallOfFameYear ? `${player.hallOfFameYear} 年入选` : '已入选') : '—'}</b></div>
          <div class="info-cell"><span>Major 赛事</span><b>${esc(eventStatText(player.majorEventMaps, player.majorEventRating))}</b></div>
          <div class="info-cell"><span>Big events</span><b>${esc(eventStatText(player.bigEventMaps, player.bigEventRating))}</b></div>
          <div class="info-cell"><span>现役战队</span><b>${esc(player.currentTeam?.name || playerNoTeamLabel(player))}</b></div>
          <div class="info-cell"><span>战队归属</span><b>${esc(player.currentTeam ? (player.currentTeam.countryZh || player.currentTeam.country || '其他') : '—')}</b></div>
          <div class="info-cell"><span>NER0 职责</span><b>${roles ? '已覆盖' : '暂无数据'}</b></div>
          <div class="info-cell"><span>Major 出场</span><b>${esc(player.majorAppearancesCount ?? 0)} 届</b></div>
        </div>
      </div>`;
  }

  function playerDrawerHtml(player) {
    const linkedCoach = player.coachProfile ? COACHES.find((coach) => coach.id === player.coachProfile.id) : null;
    let crosslinks = '';
    if (player.coachProfile) {
      if (linkedCoach) {
        crosslinks += `<button class="drawer-crosslink" type="button" data-open-person="coach" data-person-id="${esc(linkedCoach.id)}"><svg aria-hidden="true"><use href="#i-medal"></use></svg>该选手同时是教练 · 查看教练档案</button>`;
      } else if (player.coachProfile.url) {
        crosslinks += `<a class="drawer-crosslink" href="${esc(player.coachProfile.url)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-external"></use></svg>查看 HLTV 教练档案</a>`;
      }
    }
    const badges = [
      player.roles
        ? `<span class="drawer-badge">${esc(overallZh(player.roles.overall))}${overallEn(player.roles.overall) ? ` · ${esc(overallEn(player.roles.overall))}` : ''}</span>`
        : '<span class="drawer-badge">职责数据暂缺</span>',
      player.roles?.igl ? '<span class="drawer-badge igl">IGL · 指挥</span>' : '',
      player.bench ? '<span class="drawer-badge igl">替补</span>' : '',
      player.hallOfFame ? `<span class="drawer-badge gold">Hall of Fame${player.hallOfFameYear ? ` ${esc(player.hallOfFameYear)}` : ''}</span>` : '',
      player.archive === 'event_supplement' ? '<span class="drawer-badge">金/银赛事补充</span>' : '',
      player.age ? `<span class="drawer-badge">${esc(player.age)} 岁</span>` : '',
      `<span class="drawer-badge current">${esc(playerStatusLabel(player))}</span>`,
    ].join('');

    const team = player.currentTeam;
    const currentTeamLine = teamLineHtml(
      team,
      player.status === 'retired' ? '已退役' : player.status === 'inactive' ? '非现役 · 暂无现役战队' : '自由人 · 暂无现役战队',
      'muted',
    );

    const majorWins = player.majorWins.length
      ? player.majorWins.slice().sort((a, b) => (b.year || 0) - (a.year || 0) || order(b.event, a.event)).map((item) => honorRowHtml(item, 'major')).join('')
      : '<div class="inline-empty">暂无 Major 冠军记录。</div>';
    const majorMvps = player.majorMvps.length
      ? player.majorMvps.slice().sort((a, b) => (b.year || 0) - (a.year || 0) || order(b.event, a.event)).map((item) => honorRowHtml(item, 'mvp')).join('')
      : '<div class="inline-empty">暂无 Major MVP 记录。</div>';
    const top20 = player.top20.length
      ? player.top20.slice().sort((a, b) => b.year - a.year).map(top20RowHtml).join('')
      : '<div class="inline-empty">尚未入选 HLTV 年度 Top20。</div>';

    const sourceLinks = [
      player.hltvUrl ? `<a href="${esc(player.hltvUrl)}" target="_blank" rel="noopener">HLTV 选手页 <svg><use href="#i-external"></use></svg></a>` : '',
      player.hallOfFameUrl ? `<a href="${esc(player.hallOfFameUrl)}" target="_blank" rel="noopener">Hall of Fame <svg><use href="#i-external"></use></svg></a>` : '',
      player.coachProfile?.url ? `<a href="${esc(player.coachProfile.url)}" target="_blank" rel="noopener">HLTV 教练页 <svg><use href="#i-external"></use></svg></a>` : '',
      META.roleSource?.url ? `<a href="${esc(META.roleSource.url)}" target="_blank" rel="noopener">NER0 Positions Database <svg><use href="#i-external"></use></svg></a>` : '',
    ].join('');

    return `
      <div class="drawer-hero">
        <button class="icon-btn square drawer-close" type="button" id="drawerCloseBtn" aria-label="关闭选手详情"><svg><use href="#i-close"></use></svg></button>
        <div class="drawer-photo">${portraitHtml(player)}</div>
        <div class="drawer-info">
          <div class="drawer-eyebrow">${flagHtml(player.countryCode, player.countryZh || player.country)} ${esc(player.countryZh || player.country || '')} <span>·</span> ${esc(player.archive === 'hall_of_fame' ? '名人堂补充档案' : player.archive === 'event_supplement' ? '金/银赛事补充档案' : player.archive === 'retired' ? '退役选手档案' : '选手档案')}</div>
          <h2 class="drawer-name" id="drawerTitle">${esc(player.nickname)}</h2>
          <p class="drawer-realname">${esc(player.realName || '—')}</p>
          <div class="drawer-badges">${badges}</div>
          <div class="drawer-team-row">${currentTeamLine}</div>
          <div class="quick-stats">
            <div class="quick-stat gold"><b>${player.majorCount || 0}</b><span>Major 冠军</span></div>
            <div class="quick-stat orange"><b>${player.majorMvpCount || 0}</b><span>Major MVP</span></div>
            <div class="quick-stat cyan"><b>${player.top20Count || 0}</b><span>Top20 入选</span></div>
            <div class="quick-stat"><b>${player.bestTop20Rank ? `#${player.bestTop20Rank}` : '—'}</b><span>最高 Top20</span></div>
          </div>
          ${crosslinks}
        </div>
      </div>
      <div class="drawer-tabs" role="tablist" aria-label="选手资料分类">
        <button class="drawer-tab active" type="button" role="tab" aria-selected="true" aria-controls="panel-overview" id="tab-overview" data-tab="overview">概览</button>
        <button class="drawer-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-honors" id="tab-honors" data-tab="honors">荣誉记录</button>
        <button class="drawer-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-career" id="tab-career" data-tab="career">队史履历</button>
      </div>
      <div class="drawer-scroll">
        <section class="drawer-panel" id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" data-panel="overview">${playerOverviewHtml(player)}</section>
        <section class="drawer-panel" id="panel-honors" role="tabpanel" aria-labelledby="tab-honors" data-panel="honors" hidden>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-trophy"></use></svg><h3>Major 冠军</h3><small>${player.majorCount || 0} 届</small></div><div class="honor-list">${majorWins}</div></div>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-medal"></use></svg><h3>Major MVP</h3><small>${player.majorMvpCount || 0} 次</small></div><div class="honor-list">${majorMvps}</div></div>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-star"></use></svg><h3>HLTV 年度 Top20</h3><small>${player.top20Count || 0} 次入选</small></div><div class="honor-list">${top20}</div></div>
        </section>
        <section class="drawer-panel" id="panel-career" role="tabpanel" aria-labelledby="tab-career" data-panel="career" hidden>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-refresh"></use></svg><h3>效力过的队伍</h3><small>${player.teams.length} 支</small></div><div class="history-timeline">${teamsTimelineHtml(player.teams, '暂无战队履历数据。')}</div></div>
        </section>
        <div class="drawer-source-row">
          <span>数据快照：${esc(formatDateLabel(META.generatedAtLabel) || '—')}</span>
          ${player.roles ? `<span>职责更新：${esc(formatDateLabel(player.lastUpdate) || '—')}</span>` : '<span>职责数据：暂无</span>'}
          ${sourceLinks}
        </div>
      </div>`;
  }

  function coachDrawerHtml(coach) {
    const linkedPlayer = COACHES ? PLAYERS.find((p) => p.id === coach.id) : null;
    const photoIsFormer = Boolean(coach.playerProfile);
    let crosslinks = '';
    if (coach.playerProfile) {
      if (linkedPlayer) {
        crosslinks += `<button class="drawer-crosslink" type="button" data-open-person="player" data-person-id="${esc(linkedPlayer.id)}"><svg aria-hidden="true"><use href="#i-medal"></use></svg>该教练同时是选手 · 查看选手档案</button>`;
      } else if (coach.playerProfile.url) {
        crosslinks += `<a class="drawer-crosslink" href="${esc(coach.playerProfile.url)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-external"></use></svg>查看 HLTV 选手档案</a>`;
      }
    }
    const badges = [
      `<span class="drawer-badge">${esc(coachStatusLabel(coach))}</span>`,
      coach.age ? `<span class="drawer-badge">${esc(coach.age)} 岁</span>` : '',
      photoIsFormer ? '<span class="drawer-badge igl">前职业选手</span>' : '',
      coach.majorCount ? '<span class="drawer-badge gold">Major 冠军教练</span>' : '',
    ].join('');

    const currentTeamLine = teamLineHtml(coach.currentTeam, '离任 · 暂无现役队伍', 'muted');
    const majorWins = coach.majorWins?.length
      ? coach.majorWins.slice().sort((a, b) => (b.year || 0) - (a.year || 0) || order(b.event, a.event)).map((item) => honorRowHtml(item, 'major')).join('')
      : '<div class="inline-empty">暂无作为教练赢得的 Major 冠军记录。</div>';
    const sourceLinks = [
      coach.hltvUrl ? `<a href="${esc(coach.hltvUrl)}" target="_blank" rel="noopener">HLTV 教练页 <svg><use href="#i-external"></use></svg></a>` : '',
      coach.playerProfile?.url ? `<a href="${esc(coach.playerProfile.url)}" target="_blank" rel="noopener">HLTV 选手页 <svg><use href="#i-external"></use></svg></a>` : '',
      META.roleSource?.url ? `<a href="${esc(META.roleSource.url)}" target="_blank" rel="noopener">NER0 Positions Database <svg><use href="#i-external"></use></svg></a>` : '',
    ].join('');

    const playerTab = linkedPlayer
      ? `<p class="muted-copy">这位教练同时拥有 HLTV 选手档案，并已收录在当前选手库中。</p>
         <div class="quick-stats">
           <div class="quick-stat gold"><b>${linkedPlayer.majorCount || 0}</b><span>Major 冠军</span></div>
           <div class="quick-stat orange"><b>${linkedPlayer.majorMvpCount || 0}</b><span>Major MVP</span></div>
           <div class="quick-stat cyan"><b>${linkedPlayer.top20Count || 0}</b><span>Top20 入选</span></div>
           <div class="quick-stat"><b>${linkedPlayer.bestTop20Rank ? `#${linkedPlayer.bestTop20Rank}` : '—'}</b><span>最高 Top20</span></div>
         </div>
         <button class="drawer-crosslink" type="button" data-open-person="player" data-person-id="${esc(linkedPlayer.id)}"><svg aria-hidden="true"><use href="#i-medal"></use></svg>打开选手档案</button>`
      : coach.playerProfile
        ? `<p class="muted-copy">这位教练拥有 HLTV 选手档案，但不在当前的 Active / Retired 选手列表中。</p>
           <a class="drawer-crosslink" href="${esc(coach.playerProfile.url)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-external"></use></svg>查看 HLTV 选手页</a>`
        : '<div class="inline-empty">HLTV 未提供这位教练的选手档案。</div>';

    return `
      <div class="drawer-hero">
        <button class="icon-btn square drawer-close" type="button" id="drawerCloseBtn" aria-label="关闭教练详情"><svg><use href="#i-close"></use></svg></button>
        <div class="drawer-photo">${portraitHtml(coach)}</div>
        <div class="drawer-info">
          <div class="drawer-eyebrow">${flagHtml(coach.countryCode, coach.countryZh || coach.country)} ${esc(coach.countryZh || coach.country || '')} <span>·</span> 教练档案</div>
          <h2 class="drawer-name" id="drawerTitle">${esc(coach.nickname)}</h2>
          <p class="drawer-realname">${esc(coach.realName || '—')}</p>
          <div class="drawer-badges">${badges}</div>
          <div class="drawer-team-row">${currentTeamLine}</div>
          <div class="quick-stats">
            <div class="quick-stat gold"><b>${coach.majorCount || 0}</b><span>Major 冠军（执教）</span></div>
            <div class="quick-stat top20"><b>${coach.teamsCoachedCount || 0}</b><span>执教队伍</span></div>
            <div class="quick-stat"><b>${coach.majorAppearancesCount || 0}</b><span>Major 出场</span></div>
            <div class="quick-stat"><b>${coach.age ? coach.age : '—'}</b><span>年龄</span></div>
          </div>
          ${crosslinks}
        </div>
      </div>
      <div class="drawer-tabs" role="tablist" aria-label="教练资料分类">
        <button class="drawer-tab active" type="button" role="tab" aria-selected="true" aria-controls="panel-coachcareer" id="tab-coachcareer" data-tab="coachcareer">执教履历</button>
        <button class="drawer-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-playerprofile" id="tab-playerprofile" data-tab="playerprofile">选手档案</button>
      </div>
      <div class="drawer-scroll">
        <section class="drawer-panel" id="panel-coachcareer" role="tabpanel" aria-labelledby="tab-coachcareer" data-panel="coachcareer">
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-trophy"></use></svg><h3>Major 冠军（执教）</h3><small>${coach.majorCount || 0} 届</small></div><div class="honor-list">${majorWins}</div></div>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-refresh"></use></svg><h3>执教过的队伍</h3><small>${coach.teamsCoachedCount || 0} 支</small></div><div class="history-timeline">${teamsTimelineHtml(coach.teamsCoached, '暂无执教履历数据。')}</div></div>
        </section>
        <section class="drawer-panel" id="panel-playerprofile" role="tabpanel" aria-labelledby="tab-playerprofile" data-panel="playerprofile" hidden>
          <div class="drawer-section"><div class="section-head"><svg aria-hidden="true"><use href="#i-medal"></use></svg><h3>选手档案</h3></div>${playerTab}</div>
        </section>
        <div class="drawer-source-row">
          <span>数据快照：${esc(formatDateLabel(META.generatedAtLabel) || '—')}</span>
          ${sourceLinks}
        </div>
      </div>`;
  }

  function openDrawer(personType, personId) {
    const isCoach = personType === 'coach' || personType === 'coaches';
    const item = isCoach
      ? COACHES.find((coach) => coach.id === String(personId))
      : PLAYERS.find((player) => player.id === String(personId));
    if (!item) return;

    const wasOpen = !els.drawer.hidden;
    if (drawerTimer) {
      clearTimeout(drawerTimer);
      drawerTimer = null;
    }
    if (!wasOpen) lastFocused = document.activeElement;
    els.drawerInner.innerHTML = isCoach ? coachDrawerHtml(item) : playerDrawerHtml(item);
    els.drawerBackdrop.hidden = false;
    els.drawer.hidden = false;
    els.drawer.removeAttribute('inert');
    els.drawer.setAttribute('aria-hidden', 'false');
    if (!wasOpen) {
      requestAnimationFrame(() => {
        els.drawer.classList.add('is-open');
        els.drawerBackdrop.classList.add('is-open');
      });
    }
    document.body.classList.add('drawer-open');
    const scroll = els.drawerInner.querySelector('.drawer-scroll');
    if (scroll) scroll.scrollTop = 0;
    $('drawerCloseBtn')?.focus();
  }

  function closeDrawer() {
    if (els.drawer.hidden) return;
    els.drawer.classList.remove('is-open');
    els.drawerBackdrop.classList.remove('is-open');
    els.drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('drawer-open');
    drawerTimer = setTimeout(() => {
      els.drawer.hidden = true;
      els.drawerBackdrop.hidden = true;
      els.drawer.setAttribute('inert', '');
      drawerTimer = null;
    }, 320);
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus({ preventScroll: true });
  }

  function activateDrawerTab(tabName) {
    if (!els.drawerInner) return;
    els.drawerInner.querySelectorAll('.drawer-tab').forEach((button) => {
      const active = button.dataset.tab === tabName;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    els.drawerInner.querySelectorAll('.drawer-panel').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  }

  /* ------------------------------------------------------------------------
     Filter mutations
     ------------------------------------------------------------------------ */
  function clearFilter(key) {
    switch (key) {
      case 'q': state.q = ''; break;
      case 'status': state.status = 'all'; break;
      case 'country': state.country = ''; break;
      case 'team': state.team = ''; break;
      case 'teamCountry': state.teamCountry = ''; break;
      case 'roleCoverage': state.roleCoverage = ''; break;
      case 'ctRole': state.ctRole = ''; break;
      case 'tRole': state.tRole = ''; break;
      case 'majorWinner': state.majorWinner = false; break;
      case 'majorMvp': state.majorMvp = false; break;
      case 'top20': state.top20 = false; break;
      case 'hallOfFame': state.hallOfFame = false; break;
      case 'eventParticipant': state.eventParticipant = false; break;
      case 'igl': state.igl = false; break;
      case 'coachMajor': state.coachMajor = false; break;
      case 'formerPlayer': state.formerPlayer = false; break;
      default: break;
    }
    state.page = 1;
    render();
  }

  function resetFilterState() {
    state.status = 'all';
    state.country = '';
    state.team = '';
    state.teamCountry = '';
    state.roleCoverage = '';
    state.ctRole = '';
    state.tRole = '';
    state.majorWinner = false;
    state.majorMvp = false;
    state.top20 = false;
    state.hallOfFame = false;
    state.eventParticipant = false;
    state.igl = false;
    state.coachMajor = false;
    state.formerPlayer = false;
  }

  function resetAll() {
    state.q = '';
    resetFilterState();
    state.page = 1;
    render();
  }

  function switchEntity(entity) {
    if (entity === state.entity) return;
    state.entity = entity;
    resetFilterState();
    state.sort = 'honor';
    state.page = 1;
    renderFilterControls();
    render();
  }

  /* ------------------------------------------------------------------------
     PWA / install
     ------------------------------------------------------------------------ */
  function isStandaloneApp() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function updateInstallButton() {
    if (!els.installBtn) return;
    const iosInstall = isIosDevice() && /^https?:$/.test(location.protocol);
    els.installBtn.hidden = isStandaloneApp() || (!deferredInstallPrompt && !iosInstall);
  }

  function openInstallDialog() {
    if (!els.installDialog) return;
    if (typeof els.installDialog.showModal === 'function') els.installDialog.showModal();
    else els.installDialog.setAttribute('open', '');
  }

  function closeInstallDialog() {
    if (!els.installDialog) return;
    if (typeof els.installDialog.close === 'function') els.installDialog.close();
    else els.installDialog.removeAttribute('open');
  }

  function setupPwa() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButton();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallButton();
    });

    if (els.installBtn) {
      els.installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) {
          openInstallDialog();
          return;
        }
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        promptEvent.prompt();
        try {
          await promptEvent.userChoice;
        } catch {
          // The browser may reject if the prompt was already consumed.
        }
        updateInstallButton();
      });
    }

    updateInstallButton();

    const canRegisterServiceWorker = 'serviceWorker' in navigator
      && window.isSecureContext
      && /^https?:$/.test(location.protocol);
    if (!canRegisterServiceWorker) return;
    const register = () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('CS Pro DB service worker registration failed:', error);
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  /* ------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------ */
  function bindEvents() {
    els.entitySwitch.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-entity]');
      if (button) switchEntity(button.dataset.entity);
    });

    els.searchInput.addEventListener('input', () => {
      state.q = els.searchInput.value;
      state.page = 1;
      render();
    });
    els.searchClear.addEventListener('click', () => {
      state.q = '';
      state.page = 1;
      els.searchInput.focus();
      render();
    });

    els.statusFilter.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-status]');
      if (!button) return;
      state.status = button.dataset.status;
      state.page = 1;
      render();
    });

    const bindSelect = (element, key) => {
      element.addEventListener('change', () => {
        state[key] = element.value;
        state.page = 1;
        render();
      });
    };
    bindSelect(els.countryFilter, 'country');
    bindSelect(els.teamFilter, 'team');
    bindSelect(els.teamCountryFilter, 'teamCountry');
    bindSelect(els.roleCoverageFilter, 'roleCoverage');
    bindSelect(els.sortSelect, 'sort');

    const onRoleClick = (event) => {
      const button = event.target.closest('.role-chip-filter');
      if (!button) return;
      const category = button.dataset.category;
      const key = category === 'ct' ? 'ctRole' : 'tRole';
      state[key] = state[key] === button.dataset.role ? '' : button.dataset.role;
      state.page = 1;
      render();
    };
    els.ctRoleFilter.addEventListener('click', onRoleClick);
    els.tRoleFilter.addEventListener('click', onRoleClick);

    els.honorChecks.addEventListener('change', (event) => {
      const input = event.target.closest('input[data-filter-key]');
      if (!input) return;
      state[input.dataset.filterKey] = input.checked;
      state.page = 1;
      render();
    });

    els.resetFilters.addEventListener('click', resetAll);
    els.emptyReset.addEventListener('click', resetAll);

    els.activeChips.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-remove]');
      if (remove) {
        clearFilter(remove.dataset.remove);
        return;
      }
      if (event.target.closest('[data-clear-all]')) resetAll();
    });

    els.viewButtons.forEach((button) => {
      button.addEventListener('click', () => {
        state.view = button.dataset.view;
        render();
      });
    });

    els.pagination.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-page]');
      if (!button || button.disabled) return;
      const next = Number(button.dataset.page);
      if (!Number.isFinite(next)) return;
      state.page = next;
      render({ scroll: true });
    });

    const openFromEvent = (event) => {
      const target = event.target.closest('[data-person-id][data-person-type]');
      if (target) openDrawer(target.dataset.personType, target.dataset.personId);
    };
    els.playerGrid.addEventListener('click', openFromEvent);
    els.playerTableBody.addEventListener('click', openFromEvent);
    const keyOpen = (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target.closest('[data-person-id][data-person-type]');
      if (!target) return;
      event.preventDefault();
      openDrawer(target.dataset.personType, target.dataset.personId);
    };
    els.playerGrid.addEventListener('keydown', keyOpen);
    els.playerTableBody.addEventListener('keydown', keyOpen);

    els.drawerBackdrop.addEventListener('click', closeDrawer);
    els.drawer.addEventListener('click', (event) => {
      if (event.target.closest('#drawerCloseBtn')) {
        closeDrawer();
        return;
      }
      const tab = event.target.closest('.drawer-tab');
      if (tab) {
        activateDrawerTab(tab.dataset.tab);
        return;
      }
      const cross = event.target.closest('[data-open-person]');
      if (cross) {
        openDrawer(cross.dataset.openPerson, cross.dataset.personId);
      }
    });

    els.exportBtn.addEventListener('click', exportCsv);
    els.reloadBtn.addEventListener('click', () => window.location.reload());

    els.sourceBtn.addEventListener('click', () => {
      if (typeof els.sourceDialog.showModal === 'function') els.sourceDialog.showModal();
      else els.sourceDialog.setAttribute('open', '');
    });
    els.sourceCloseBtn.addEventListener('click', () => {
      if (typeof els.sourceDialog.close === 'function') els.sourceDialog.close();
      else els.sourceDialog.removeAttribute('open');
    });
    els.sourceDialog.addEventListener('click', (event) => {
      if (event.target === els.sourceDialog) {
        if (typeof els.sourceDialog.close === 'function') els.sourceDialog.close();
        else els.sourceDialog.removeAttribute('open');
      }
    });
    if (els.installCloseBtn) els.installCloseBtn.addEventListener('click', closeInstallDialog);
    if (els.installDialog) {
      els.installDialog.addEventListener('click', (event) => {
        if (event.target === els.installDialog) closeInstallDialog();
      });
    }

    els.filterToggle.addEventListener('click', () => {
      const isOpen = els.filters.classList.toggle('is-open');
      els.filterToggle.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) els.filters.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.addEventListener('keydown', (event) => {
      const tag = (event.target?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable;
      const dialogOpen = els.sourceDialog.open || Boolean(els.installDialog?.open);
      if (event.key === '/' && !typing && !dialogOpen && els.drawer.hidden) {
        event.preventDefault();
        els.searchInput.focus();
        els.searchInput.select();
      }
      if (event.key === 'Escape') {
        if (!els.drawer.hidden) {
          event.preventDefault();
          closeDrawer();
        } else if (els.filters.classList.contains('is-open')) {
          els.filters.classList.remove('is-open');
          els.filterToggle.setAttribute('aria-expanded', 'false');
        }
      }
    });

    document.addEventListener('error', (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      if (img.dataset.fallback) {
        const fallback = document.createElement('div');
        fallback.className = img.closest('.table-avatar') ? 'table-avatar-fallback' : 'portrait-fallback';
        fallback.textContent = img.dataset.fallback;
        img.replaceWith(fallback);
      } else if (img.classList.contains('flag')) {
        img.style.visibility = 'hidden';
      }
    }, true);
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  renderHeader();
  renderHeroStats();
  renderTabCounts();
  renderSourceDialog();
  renderFilterControls();
  bindEvents();
  setupPwa();
  render();
})();
