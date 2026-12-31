-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
-- 体验机位在叫号时分配，预计结束时间在实际开场后确定。
ALTER TABLE q_ticket ADD COLUMN station_no INT CHECK (station_no BETWEEN 1 AND 6);
ALTER TABLE q_ticket ADD COLUMN planned_end BIGINT;
CREATE INDEX station_phase ON q_ticket(service_key,station_no,phase);
