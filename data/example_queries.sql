-- CS Pro DB — example queries for data/cs_players.db
-- Open the database with any SQLite client (DB Browser for SQLite, sqlite3 CLI, DataGrip, etc.).

-- 1. All players, sorted by Major titles then Top20 appearances.
SELECT nickname, real_name, country_zh, status_zh, current_team_name,
       ct_role_zh, t_role_zh, major_count, major_mvp_count, top20_count, best_top20_rank
FROM players
ORDER BY major_count DESC, major_mvp_count DESC, top20_count DESC, nickname;

-- 2. Players with at least one Major title and at least one Major MVP.
SELECT nickname, country_zh, major_count, major_mvp_count, top20_count
FROM players
WHERE major_count > 0 AND major_mvp_count > 0
ORDER BY major_count DESC, major_mvp_count DESC;

-- 3. Rosters grouped by current team and team region.
SELECT current_team_name, current_team_country_zh, COUNT(*) AS players
FROM players
WHERE current_team_id IS NOT NULL
GROUP BY current_team_id
ORDER BY players DESC, current_team_name;

-- 4. Players whose CT/T role data is missing from the NER0 Roles sheet.
SELECT COUNT(*) AS players_without_roles
FROM players
WHERE has_ner0_roles = 0;

SELECT nickname, country_zh, status_zh, current_team_name
FROM players
WHERE has_ner0_roles = 0
ORDER BY major_count DESC, top20_count DESC, nickname;

-- 5. Count available CT/T role combinations.
SELECT ct_role_zh, t_role_zh, COUNT(*) AS players
FROM players
WHERE has_ner0_roles = 1
GROUP BY ct_role, t_role
ORDER BY players DESC;

-- 6. Every Major title with year, winning team and whether that player was also MVP.
SELECT p.nickname, m.year, m.event, m.team, m.is_mvp
FROM major_appearances m
JOIN players p ON p.id = m.player_id
WHERE m.is_win = 1
ORDER BY m.year DESC, m.event, p.nickname;

-- 7. Top20 history for a specific player (replace 'ZywOo').
SELECT p.nickname, t.year, t.rank
FROM top20 t
JOIN players p ON p.id = t.player_id
WHERE p.nickname = 'ZywOo'
ORDER BY t.year;

-- 8. Teams a player has represented, with team region and periods.
SELECT p.nickname, pt.team_name, pt.country_zh, pt.periods, pt.is_current
FROM player_teams pt
JOIN players p ON p.id = pt.player_id
WHERE p.nickname = 'apEX'
ORDER BY pt.is_current DESC, pt.periods;

-- 9. Map-by-map roles for one player.
SELECT p.nickname, mr.map, mr.ct_role, mr.t_role
FROM map_roles mr
JOIN players p ON p.id = mr.player_id
WHERE p.nickname = 'ZywOo';

-- 10. Player country distribution.
SELECT country_zh, COUNT(*) AS players
FROM players
GROUP BY country_code, country_zh
ORDER BY players DESC, country_zh;

-- 11. Coaches ordered by Major titles as a coach, then Major appearances.
SELECT nickname, real_name, country_zh, status_zh, current_team_name,
       major_count, major_appearances_count, teams_coached_count
FROM coaches
ORDER BY major_count DESC, major_appearances_count DESC, nickname;

-- 12. Current coaching staff by team.
SELECT current_team_name, current_team_country_zh, nickname, country_zh
FROM coaches
WHERE current_team_id IS NOT NULL
ORDER BY current_team_name, nickname;

-- 13. Coaches with current coaching jobs and a linked player page.
SELECT nickname, current_team_name, current_team_country_zh, player_profile_url
FROM coaches
WHERE current_team_id IS NOT NULL AND player_profile_id IS NOT NULL
ORDER BY nickname;

-- 14. Coaches with at least one Major as a coach, and their title events.
SELECT c.nickname, m.year, m.event, m.team
FROM coach_major_appearances m
JOIN coaches c ON c.id = m.coach_id
WHERE m.is_win = 1
ORDER BY m.year DESC, m.event, c.nickname;

-- 15. Teams coached by a specific coach (replace 'zonic').
SELECT c.nickname, ct.team_name, ct.country_zh, ct.periods, ct.is_current
FROM coach_teams ct
JOIN coaches c ON c.id = ct.coach_id
WHERE c.nickname = 'zonic'
ORDER BY ct.is_current DESC, ct.periods;

-- 16. Players who also have a discoverable HLTV coach profile.
SELECT p.nickname, p.status_zh, p.coach_profile_url
FROM players p
WHERE p.coach_profile_id IS NOT NULL
ORDER BY p.nickname;

-- 17. Hall of Fame members and their induction year.
SELECT nickname, country_zh, status_zh, archive, hall_of_fame_year, hall_of_fame_url
FROM players
WHERE hall_of_fame = 1
ORDER BY hall_of_fame_year DESC, nickname;

-- 18. Hall of Fame supplement players who were not in the Active/Retired archive.
SELECT nickname, country_zh, status_zh, hall_of_fame_year, hltv_url
FROM players
WHERE archive = 'hall_of_fame'
ORDER BY nickname;

-- 19. Players whose HLTV page does not mark them retired but who have no active team.
SELECT nickname, real_name, country_zh, hall_of_fame_year
FROM players
WHERE status = 'inactive'
ORDER BY nickname;

-- 20. Players who participated in HLTV Majors or Big events (at least one map).
SELECT nickname, country_zh, archive, status_zh,
       major_event_maps, major_event_rating, big_event_maps, big_event_rating
FROM players
WHERE event_participant = 1
ORDER BY COALESCE(major_event_maps, 0) + COALESCE(big_event_maps, 0) DESC, nickname;

-- 21. Event-supplement players who were not in the Active/Retired or Hall of Fame lists.
SELECT nickname, country_zh, status_zh, major_event_maps, big_event_maps
FROM players
WHERE archive = 'event_supplement'
ORDER BY COALESCE(major_event_maps, 0) + COALESCE(big_event_maps, 0) DESC, nickname;
