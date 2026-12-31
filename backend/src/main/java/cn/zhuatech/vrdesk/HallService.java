// 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
package cn.zhuatech.vrdesk;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

/** 锁定单场馆队列。体验区分配、票据指标与审计记录同事务提交。知华科技 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@Service
class HallService {
  @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager entities;
  final Halls halls;
  final Accounts accounts;
  final JdbcTemplate db;
  final JsonMapper json = new JsonMapper();
  final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

  @Value("${queue.engine}")
  String url;

  @Value("${queue.secret}")
  String secret;

  HallService(Halls h, Accounts a, JdbcTemplate j) {
    halls = h;
    accounts = a;
    db = j;
  }

  /** 向内部规则引擎提交快照，读取验证后的结果。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @SuppressWarnings("unchecked")
  Map<String, Object> compute(
      Hall hall, Actor actor, String owner, Map<String, Object> body, boolean tick, boolean seed) {
    Map<String, Object> input = new HashMap<>();
    input.put("doc", hall.payload);
    input.put("config", hall.settings);
    input.put("role", actor.scope());
    input.put("owner", owner);
    input.put("tick", tick);
    input.put("body", body);
    input.put("seed", seed);
    try {
      var request =
          HttpRequest.newBuilder(URI.create(url))
              .timeout(Duration.ofSeconds(6))
              .header("X-Engine", secret)
              .header("Content-Type", "application/json")
              .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(input)))
              .build();
      var response = http.send(request, HttpResponse.BodyHandlers.ofString());
      Map<String, Object> out = json.readValue(response.body(), Map.class);
      if (response.statusCode() != 200)
        throw new ResponseStatusException(
            response.statusCode() == 403 ? HttpStatus.FORBIDDEN : HttpStatus.CONFLICT,
            Objects.toString(out.get("error"), "处理失败"));
      return out;
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "请求中断");
    } catch (java.io.IOException ex) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "队列暂不可用");
    }
  }

  // 只写发生状态变化的票据。离线恢复时重建统计，不持久化访客身份到报表。
  /** 同步队列快照和变动号票，供报表查询。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @SuppressWarnings("unchecked")
  void persist(Hall h, Map<String, Object> result, boolean seed) {
    if (!Boolean.TRUE.equals(result.get("changed"))) return;
    Map<String, Map> old = new HashMap<>();
    if (h.payload != null && !seed) {
      for (Object o : (List) json.readValue(h.payload, Map.class).get("tickets")) {
        Map t = (Map) o;
        old.put(t.get("id").toString(), t);
      }
    }
    h.payload = (String) result.get("doc");
    h.scheduled = Boolean.TRUE.equals(result.get("schedule"));
    for (Map<String, Object> t : (List<Map<String, Object>>) result.get("tickets")) {
      Map prev = old.get(t.get("id"));
      if (prev != null
          && t.entrySet().stream()
              .allMatch(v -> Objects.equals(v.getValue(), prev.get(v.getKey())))) continue;
      db.update(
          "insert into q_ticket(id,code,service_key,visit_day,phase,desk,issued,called,started,finished,rating,calls,party_size,wait_from,station_no,planned_end) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) on duplicate key update phase=values(phase),desk=values(desk),called=values(called),started=values(started),finished=values(finished),rating=values(rating),calls=values(calls),wait_from=values(wait_from),station_no=values(station_no),planned_end=values(planned_end)",
          t.get("id"),
          t.get("code"),
          t.get("service"),
          t.get("day"),
          t.get("status"),
          t.get("desk"),
          t.get("at"),
          t.get("firstCalled"),
          t.get("started"),
          t.get("end"),
          t.get("rating"),
          t.get("calls"),
          t.get("size"),
          t.get("waitFrom"),
          t.get("station"),
          t.get("until"));
    }
  }

  /** 锁定场馆并处理读写，保证同一号码只分配给一个体验区。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional
  @SuppressWarnings("unchecked")
  public Map<String, Object> state(Actor a, String owner, Map<String, Object> body) {
    Hall h = body == null ? halls.findById(1).orElseThrow() : halls.acquire();
    if (h.payload == null) {
      entities.refresh(h, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
      if (h.payload == null) persist(h, compute(h, a, owner, null, false, false), false);
    }
    Map<String, Object> result = compute(h, a, owner, body, false, false);
    persist(h, result, false);
    if (body != null)
      accounts.audit(a.login(), String.valueOf(body.get("op")), subject(body), "成功");
    var state = (Map<String, Object>) result.get("state");
    state.put("admin", a.admin());
    state.put("manageRules", a.can("rules"));
    state.put("signedIn", !a.login().equals("guest"));
    return state;
  }

  /** 为队列审计提取合法的号票标识或项目代码。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  private String subject(Map<String, Object> body) {
    if (Set.of("clean", "maintenance", "restore").contains(body.get("op"))) {
      String station = Objects.toString(body.get("station"), "");
      return station.matches("[1-6]") ? body.get("desk") + "-" + station : "-";
    }
    String label =
        Objects.toString(
            body.get("id"),
            Objects.toString(body.get("service"), Objects.toString(body.get("desk"), "-")));
    return label.matches("[a-zA-Z0-9-]{1,48}") ? label : "-";
  }

  /** 在场馆锁内验证配置，校验失败则回滚。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional
  public void configure(Actor a, Map<String, Object> settings) {
    Hall h = halls.acquire();
    var current = (Map<?, ?>) compute(h, a, "", null, false, false).get("state");
    var site = (Map<?, ?>) current.get("site");
    if (!Objects.equals(settings.get("version"), site.get("version")))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "设置已更新，请刷新");
    settings.put("version", ((Number) site.get("version")).intValue() + 1);
    h.settings = json.writeValueAsString(settings);
    compute(h, a, "", null, false, false);
    accounts.audit(a.login(), "save.site", "项目字典与场馆", "成功");
  }

  /** 对启用计时的队列执行到期动作并记录变更。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional
  @Scheduled(fixedDelay = 1500, initialDelay = 5000)
  public void tick() {
    if (!Boolean.TRUE.equals(
        db.queryForObject("select scheduled from q_hall where id=1", Boolean.class))) return;
    Hall h = halls.acquire();
    var result = compute(h, new Actor("system", "", Set.of(), 0), "", null, true, false);
    if (Boolean.TRUE.equals(result.get("changed"))) {
      persist(h, result, false);
      accounts.audit("system", "automatic", "队列", "成功");
    }
  }

  /** 仅当已有快照且指标为空时重建号票数据。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Transactional
  public void rebuild() {
    Hall h = halls.acquire();
    if (h.payload != null && db.queryForObject("select count(*) from q_ticket", Integer.class) == 0)
      persist(h, compute(h, new Actor("system", "", Set.of(), 0), "", null, false, true), true);
  }
}
