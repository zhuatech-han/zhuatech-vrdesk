// 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
package cn.zhuatech.vrdesk;

import jakarta.persistence.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;

/** 单场馆入口，建立事务边界、访问隔离与首个管理员。知华科技 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@EnableScheduling
@SpringBootApplication
public class VRDesk {
  /** 启动场馆服务及自动叫号任务。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  public static void main(String[] args) {
    SpringApplication.run(VRDesk.class, args);
  }

  /** 禁用框架生成的默认用户，统一从员工目录登录。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Bean
  org.springframework.security.core.userdetails.UserDetailsService noDefaultUsers() {
    return name -> {
      throw new org.springframework.security.core.userdetails.UsernameNotFoundException("invalid");
    };
  }

  /** 为员工口令创建 BCrypt 编码器。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Bean
  BCryptPasswordEncoder encoder() {
    return new BCryptPasswordEncoder(11);
  }

  /** 首次建库时写入管理员，重启保留现有口令。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Bean
  ApplicationRunner bootstrap(
      JdbcTemplate db, BCryptPasswordEncoder encoder, @Value("${queue.initial}") String password) {
    return args -> {
      if (db.queryForObject("select count(*) from q_account", Integer.class) == 0) {
        if (password.length() < 16
            || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
          throw new IllegalArgumentException("初始化口令长度须为16至72字节");
        db.update(
            "insert into q_account(login,display_name,org_id,role_id,desk,pwd,enabled) values('admin','系统管理员',1,1,'A',?,true)",
            encoder.encode(password));
      }
    };
  }

  // 浏览器写入只允许同源 JSON 和自定义请求头，跨域预检不体验。项目权限按当前账号逐次校验。
  /** 限制服务端点并检查写请求头和内容类型。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Bean
  SecurityFilterChain security(HttpSecurity http) throws Exception {
    return http.csrf(c -> c.disable())
        .cors(c -> c.disable())
        .logout(c -> c.disable())
        .authorizeHttpRequests(
            a ->
                a.requestMatchers("/api/**", "/actuator/health", "/error")
                    .permitAll()
                    .anyRequest()
                    .denyAll())
        .addFilterBefore(
            new OncePerRequestFilter() {
              protected void doFilterInternal(
                  HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                  throws IOException, ServletException {
                if (!"GET".equals(req.getMethod())) {
                  String type = req.getContentType();
                  if (!"POST".equals(req.getMethod())
                      || !"1".equals(req.getHeader("X-Queue"))
                      || type == null
                      || !"application/json".equalsIgnoreCase(type.split(";")[0])
                      || "cross-site".equals(req.getHeader("Sec-Fetch-Site"))) {
                    res.sendError(403);
                    return;
                  }
                }
                chain.doFilter(req, res);
              }
            },
            AuthorizationFilter.class)
        .build();
  }
}

/** 保存单场馆队列、项目配置和定时任务开关。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@Entity
@Table(name = "q_hall")
class Hall {
  @Id Integer id;

  @Column(columnDefinition = "LONGTEXT")
  String payload;

  @Column(columnDefinition = "LONGTEXT")
  String settings;

  boolean scheduled;
}

/** 在同一事务内读取并锁定场馆状态。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
interface Halls extends JpaRepository<Hall, Integer> {
  /** 获取场馆写锁，串行处理并发叫号。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @org.springframework.data.jpa.repository.Query("select h from Hall h where h.id=1")
  Hall acquire();
}

/** 将权限、参数及数据冲突转换为前端可处理的错误。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
@RestControllerAdvice
class Errors {
  /** 保留项目拒绝状态并隐藏内部异常。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @ExceptionHandler(ResponseStatusException.class)
  org.springframework.http.ResponseEntity<?> denied(ResponseStatusException e) {
    return org.springframework.http.ResponseEntity.status(e.getStatusCode())
        .body(Map.of("error", Objects.toString(e.getReason(), "请求失败")));
  }

  @ExceptionHandler({
    org.springframework.dao.DataIntegrityViolationException.class,
    IllegalArgumentException.class
  })
  /** 返回目录或数据库约束冲突。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> invalid() {
    return Map.of("error", "请检查内容、重名或关联记录");
  }
}
