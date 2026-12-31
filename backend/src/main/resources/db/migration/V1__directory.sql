-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
CREATE TABLE q_org (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(48) NOT NULL UNIQUE
);
CREATE TABLE q_role (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(48) NOT NULL UNIQUE, grants_csv VARCHAR(255) NOT NULL
);
CREATE TABLE q_account (
  login VARCHAR(40) PRIMARY KEY, display_name VARCHAR(48) NOT NULL,
  org_id BIGINT NOT NULL, role_id BIGINT NOT NULL, desk VARCHAR(2) NOT NULL,
  pwd VARCHAR(80) NOT NULL, enabled BOOLEAN NOT NULL, generation INT NOT NULL DEFAULT 1,
  FOREIGN KEY(org_id) REFERENCES q_org(id), FOREIGN KEY(role_id) REFERENCES q_role(id)
);
CREATE TABLE q_menu (
  code VARCHAR(24) PRIMARY KEY, title VARCHAR(32) NOT NULL, ordinal INT NOT NULL, visible BOOLEAN NOT NULL
);
CREATE TABLE q_hall (
 id INT PRIMARY KEY, payload LONGTEXT, settings LONGTEXT, scheduled BOOLEAN NOT NULL
);
INSERT INTO q_hall(id,scheduled) VALUES(1,false);
INSERT INTO q_org(title) VALUES ('场馆');
INSERT INTO q_role(title,grants_csv) VALUES
('系统管理员','desk,rules,stats,export,audit,accounts,roles,orgs,menus,site'),
('体验区专员','desk'),('运营主管','stats,export,audit');
INSERT INTO q_menu VALUES ('stats','运营概览',10,true),('accounts','员工账号',20,true),('roles','角色权限',30,true),
('orgs','部门管理',40,true),('menus','菜单管理',50,true),('site','项目与参数',60,true),('audit','审计日志',70,true);
