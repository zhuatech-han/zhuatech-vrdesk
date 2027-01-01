// 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
package cn.zhuatech.vrdesk;

import jakarta.servlet.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** 记录当前用户、绑定的体验区及本次请求可用的权限。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
record Actor(String login, String desk, Set<String> grants, int generation) {
  boolean admin() {
    return login.equals("admin");
  }

  boolean can(String permission) {
    return admin() || grants.contains(permission);
  }

  String scope() {
    return admin() ? "admin" : can("desk") ? desk : "guest";
  }
}

/** 承载登录请求，口令仅用于验证。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
record Credentials(String login, String password) {}

/** 目录变更参数，由服务按资源类型校验。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
record Edit(
    String kind,
    String key,
    String title,
    String password,
    Long org,
    Long role,
    String desk,
    List<String> grants,
    Boolean enabled,
    Integer ordinal,
    Boolean visible,
    Boolean remove,
    Boolean existing) {}

/** 校验员工身份、管理角色及记录变更。知华科技 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@RestController
@RequestMapping("/api")
class Accounts {
  static final Set<String> permissions =
      Set.of("desk", "stats", "export", "audit", "rules", "site");
  final JdbcTemplate db;
  final BCryptPasswordEncoder encoder;
  final String dummy;

  @Value("${server.servlet.session.cookie.secure:false}")
  boolean secure;

  boolean secureCookie() {
    return secure;
  }

  Accounts(JdbcTemplate db, BCryptPasswordEncoder encoder) {
    this.db = db;
    this.encoder = encoder;
    this.dummy = encoder.encode(UUID.randomUUID().toString());
  }

  static void check(boolean ok) {
    if (!ok) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请检查填写内容和关联记录");
  }

  static String text(String s, int len) {
    check(s != null && !s.isBlank() && s.length() <= len && !s.matches(".*[<>&].*"));
    return s.strip();
  }

  /** 记录操作人、对象和结果，供后台追溯。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  void audit(String login, String action, String subject, String result) {
    db.update(
        "insert into q_audit(event_ms,actor,action_name,subject,result) values(?,?,?,?,?)",
        System.currentTimeMillis(),
        login,
        action,
        subject,
        result);
  }

  /** 重新查询员工权限，停用或更新后旧会话失效。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  Actor actor(HttpSession session) {
    Actor guest = new Actor("guest", "", Set.of(), 0);
    if (!(session.getAttribute("login") instanceof String name)) return guest;
    List<Actor> rows =
        db.query(
            "select login,desk,grants_csv,generation from q_account a join q_role r on a.role_id=r.id where login=? and enabled=true",
            (rs, i) ->
                new Actor(
                    rs.getString(1),
                    rs.getString(2),
                    new HashSet<>(List.of(rs.getString(3).split(","))),
                    rs.getInt(4)),
            name);
    return rows.isEmpty()
            || !Objects.equals(rows.getFirst().generation(), session.getAttribute("generation"))
        ? guest
        : rows.getFirst();
  }

  /** 检查当前会话是否具有指定项目权限。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  Actor require(HttpSession s, String p) {
    var a = actor(s);
    if (!a.can(p)) {
      audit(a.login(), "denied", p, "拒绝");
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "无权访问，请重新登录");
    }
    return a;
  }

  // 只记录成功身份或匿名失败，不记录口令、会话和访客标识。
  /** 核对员工口令，更新会话标识并记录登录。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @PostMapping("/login")
  Map<String, Object> login(@RequestBody Credentials c, HttpServletRequest req) {
    String id = c.login() == null ? "" : c.login().strip();
    check(id.matches("[a-z][a-z0-9._-]{2,39}") && !id.equals("guest"));
    String password = c.password();
    check(password != null && password.getBytes(StandardCharsets.UTF_8).length <= 72);
    var rows = db.queryForList("select pwd,generation,enabled from q_account where login=?", id);
    var row = rows.isEmpty() ? Map.<String, Object>of() : rows.getFirst();
    if (!encoder.matches(password, (String) row.getOrDefault("pwd", dummy))
        || rows.isEmpty()
        || !Boolean.TRUE.equals(row.get("enabled"))
            && !Objects.equals("1", String.valueOf(row.get("enabled")))) {
      audit("guest", "login", "-", "拒绝");
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "账号或密码错误");
    }
    HttpSession s = req.getSession();
    req.changeSessionId();
    s.setAttribute("login", id);
    s.setAttribute("generation", row.get("generation"));
    audit(id, "login", "-", "成功");
    return Map.of("ok", true);
  }

  /** 记录退出并使当前会话失效。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @PostMapping("/logout")
  Map<String, Object> logout(HttpSession s) {
    audit(actor(s).login(), "logout", "-", "成功");
    s.invalidate();
    return Map.of("ok", true);
  }

  /** 按权限及菜单可见性生成当前用户的导航。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @GetMapping("/me")
  Map<String, Object> me(HttpSession s) {
    Actor a = actor(s);
    var menus =
        db
            .queryForList("select code,title,ordinal,visible from q_menu order by ordinal,code")
            .stream()
            .filter(
                m ->
                    a.can(m.get("code").toString())
                        && (a.admin()
                            || Boolean.TRUE.equals(m.get("visible"))
                            || "1".equals(String.valueOf(m.get("visible")))))
            .toList();
    return Map.of(
        "login",
        a.login(),
        "desk",
        a.desk(),
        "admin",
        a.admin(),
        "permissions",
        a.grants(),
        "menus",
        menus);
  }

  /** 先鉴权，再按资源白名单查询。字段名和排序方向均由服务器决定。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional(noRollbackFor = ResponseStatusException.class)
  @GetMapping("/directory/page")
  Map<String, Object> directoryPage(
      HttpSession s,
      @RequestParam String kind,
      @RequestParam(defaultValue = "1") int page,
      @RequestParam(defaultValue = "") String keyword,
      @RequestParam(defaultValue = "") String status,
      @RequestParam(defaultValue = "") String sort,
      @RequestParam(defaultValue = "false") boolean desc) {
    require(s, kind.equals("audit") ? "audit" : "accounts");
    check(page >= 1 && keyword.length() <= 100);
    String query =
        switch (kind) {
          case "accounts" ->
              "select a.login,a.display_name as title,a.org_id as org,a.role_id as role,a.desk,a.enabled,o.title as department,r.title as job from q_account a join q_org o on o.id=a.org_id join q_role r on r.id=a.role_id";
          case "roles" -> "select id,title,grants_csv from q_role";
          case "orgs" -> "select id,title from q_org";
          case "menus" -> "select code,title,ordinal,visible from q_menu";
          case "audit" -> "select id,event_ms,actor,action_name,subject,result from q_audit";
          default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        };
    List<String> fields =
        switch (kind) {
          case "accounts" -> List.of("login", "title", "department", "job", "desk", "enabled");
          case "roles" -> List.of("id", "title", "grants_csv");
          case "menus" -> List.of("code", "title", "ordinal", "visible");
          case "audit" -> List.of("id", "event_ms", "actor", "action_name", "subject", "result");
          default -> List.of("id", "title");
        };
    String source = " from (" + query + ") entries_view where 1=1";
    List<Object> args = new ArrayList<>();
    if (!keyword.isBlank()) {
      source += " and locate(lower(?),lower(concat_ws(' '," + String.join(",", fields) + ")))>0";
      args.add(keyword.trim());
    }
    if (!status.isBlank()) {
      check((kind.equals("accounts") || kind.equals("menus")) && Set.of("0", "1").contains(status));
      source += kind.equals("accounts") ? " and enabled=?" : " and visible=?";
      args.add(Integer.valueOf(status));
    }
    long total =
        Objects.requireNonNull(
            db.queryForObject("select count(*)" + source, Long.class, args.toArray()));
    long current = Math.min(page, Math.max(1, (total + 9) / 10));
    String order =
        switch (kind) {
          case "audit" -> "id desc";
          case "menus" -> "ordinal,code";
          default -> fields.getFirst();
        };
    if (!sort.isBlank()) {
      String column =
          fields.stream()
              .filter(sort::equals)
              .findFirst()
              .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST));
      order = column + (desc ? " desc," : " asc,") + order;
    }
    args.add((current - 1) * 10);
    Map<String, Object> result = new HashMap<>();
    result.put(
        "rows",
        db.queryForList(
            "select *" + source + " order by " + order + " limit 10 offset ?", args.toArray()));
    result.put("page", current);
    result.put("total", total);
    if (kind.equals("accounts")) {
      result.put("orgs", db.queryForList("select id,title from q_org order by id"));
      result.put("roles", db.queryForList("select id,title from q_role order by id"));
    }
    return result;
  }

  /** 返回员工、部门、角色和菜单，不返回密码摘要。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @GetMapping("/directory")
  Map<String, Object> directory(HttpSession s) {
    require(s, "accounts");
    return Map.of(
        "accounts",
        db.queryForList(
            "select a.login,a.display_name as title,a.org_id as org,a.role_id as role,a.desk,a.enabled,o.title as department,r.title as job from q_account a join q_org o on o.id=a.org_id join q_role r on r.id=a.role_id order by a.login"),
        "orgs",
        db.queryForList("select id,title from q_org order by id"),
        "roles",
        db.queryForList("select id,title,grants_csv from q_role order by id"),
        "menus",
        db.queryForList("select code,title,ordinal,visible from q_menu order by ordinal,code"));
  }

  /** 按时间倒序获取最近操作记录。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @GetMapping("/audit")
  List<Map<String, Object>> auditLog(HttpSession s) {
    require(s, "audit");
    return db.queryForList(
        "select id,event_ms,actor,action_name,subject,result from q_audit order by id desc limit 1000");
  }

  /** 管理目录。内置管理员、权限边界及引用中的部门受保护。https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional
  @PostMapping("/directory")
  Map<String, Object> edit(HttpSession s, @RequestBody Edit e) {
    Actor a = require(s, "accounts");
    String kind = text(e.kind(), 16);
    String key = e.key() == null ? "" : e.key();
    boolean remove = Boolean.TRUE.equals(e.remove());
    String title = remove ? "" : text(e.title(), 32);
    int n;
    switch (kind) {
      case "accounts" -> {
        check(key.matches("[a-z][a-z0-9._-]{2,39}") && !key.equals("guest"));
        if (remove) {
          check(!key.equals("admin"));
          n = db.update("delete from q_account where login=?", key);
        } else {
          check(
              e.role() != null
                  && e.org() != null
                  && e.enabled() != null
                  && e.desk() != null
                  && List.of("A", "B", "C", "D").contains(e.desk()));
          if (key.equals("admin")) check(e.enabled() && e.role() == 1L);
          else check(e.role() != 1L);
          boolean exists =
              db.queryForObject("select count(*) from q_account where login=?", Integer.class, key)
                  > 0;
          check(exists == Boolean.TRUE.equals(e.existing()));
          String hash = null;
          if (e.password() != null && !e.password().isEmpty()) {
            check(
                e.password().strip().length() >= 12
                    && e.password().getBytes(StandardCharsets.UTF_8).length <= 72);
            hash = encoder.encode(e.password());
          }
          if (exists)
            n =
                db.update(
                    "update q_account set display_name=?,org_id=?,role_id=?,desk=?,enabled=?,pwd=coalesce(?,pwd),generation=generation+1 where login=?",
                    title,
                    e.org(),
                    e.role(),
                    e.desk(),
                    e.enabled(),
                    hash,
                    key);
          else {
            check(hash != null);
            n =
                db.update(
                    "insert into q_account(display_name,org_id,role_id,desk,enabled,pwd,login,generation) values(?,?,?,?,?,?,?,?)",
                    title,
                    e.org(),
                    e.role(),
                    e.desk(),
                    e.enabled(),
                    hash,
                    key,
                    new java.security.SecureRandom().nextInt(1000000000) + 1);
          }
        }
      }
      case "roles", "orgs" -> {
        long id = key.isBlank() ? 0 : Long.parseLong(key);
        check(id != 1 && id >= 0);
        if (remove)
          n =
              db.update(
                  kind.equals("roles")
                      ? "delete from q_role where id=?"
                      : "delete from q_org where id=?",
                  id);
        else if (kind.equals("orgs"))
          n =
              id == 0
                  ? db.update("insert into q_org(title) values(?)", title)
                  : db.update("update q_org set title=? where id=?", title, id);
        else {
          check(e.grants() != null && permissions.containsAll(e.grants()) && !e.grants().isEmpty());
          check(!e.grants().contains("rules") || e.grants().contains("desk"));
          check(!e.grants().contains("export") || e.grants().contains("stats"));
          String csv = String.join(",", new TreeSet<>(e.grants()));
          n =
              id == 0
                  ? db.update("insert into q_role(title,grants_csv) values(?,?)", title, csv)
                  : db.update("update q_role set title=?,grants_csv=? where id=?", title, csv, id);
        }
      }
      case "menus" -> {
        check(
            !remove
                && e.ordinal() != null
                && e.ordinal() >= 0
                && e.ordinal() <= 999
                && e.visible() != null);
        n =
            db.update(
                "update q_menu set title=?,ordinal=?,visible=? where code=?",
                title,
                e.ordinal(),
                e.visible(),
                key);
      }
      default -> throw new IllegalArgumentException();
    }
    check(n == 1);
    audit(a.login(), (remove ? "remove." : "save.") + kind, key.isBlank() ? title : key, "成功");
    return Map.of("ok", true);
  }
}
