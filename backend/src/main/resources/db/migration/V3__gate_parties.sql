-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
-- 一张票代表一组同行游客，统计体验人次时使用同行人数。
ALTER TABLE q_ticket ADD COLUMN party_size INT NOT NULL DEFAULT 1 CHECK(party_size BETWEEN 1 AND 8);
-- 预约等待时长以到访日零点和实际取号时间中较晚者为起点。
ALTER TABLE q_ticket ADD COLUMN wait_from BIGINT;
UPDATE q_ticket SET wait_from=issued WHERE wait_from IS NULL;
CREATE INDEX ticket_gate_day ON q_ticket(service_key,visit_day,phase);
