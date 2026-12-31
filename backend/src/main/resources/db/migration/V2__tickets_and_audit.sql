-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
CREATE TABLE q_ticket(
  id VARCHAR(36) PRIMARY KEY, code VARCHAR(32) NOT NULL UNIQUE, service_key CHAR(1) NOT NULL,
  visit_day DATE NOT NULL, phase VARCHAR(12) NOT NULL, desk VARCHAR(2),
  issued BIGINT NOT NULL,called BIGINT,started BIGINT,finished BIGINT, rating INT, calls INT NOT NULL,
  CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  CHECK (phase IN ('waiting','calling','playing','done','cancelled','missed'))
);
CREATE INDEX ticket_day_phase ON q_ticket(visit_day,phase,service_key);
CREATE TABLE q_audit(
 id BIGINT AUTO_INCREMENT PRIMARY KEY, event_ms BIGINT NOT NULL, actor VARCHAR(40) NOT NULL,
 action_name VARCHAR(40) NOT NULL, subject VARCHAR(96) NOT NULL, result VARCHAR(16) NOT NULL
);
CREATE INDEX audit_actor ON q_audit(actor,event_ms);
