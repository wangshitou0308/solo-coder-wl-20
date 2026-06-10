# 通用排期与资源预约服务系统

## 项目简介
面向任意可预约资源的通用排期引擎后端API，支持会议室预约、工位预约、仪器借用、运动场地、课程预约等多场景。

## 技术栈
- Node.js + TypeScript
- Express.js
- TypeORM + PostgreSQL
- JWT 认证
- bcryptjs 密码加密
- class-validator 参数校验
- axios 回调通知

## 业务模块

### 1. 资源定义模块
- 资源分组（层级树形）管理
- 资源属性：预约粒度（30分钟~全天）、单次最大/最小时长、独占/共享模式、容量
- 每日可预约时段窗口、周可用日
- 提前预约最远天数、最少提前分钟
- 启用/停用/维护 三种状态

### 2. 预约规则引擎模块
- 7 种规则类型：
  - daily_limit: 每日预约次数上限
  - weekly_limit: 每周预约次数上限
  - duration_limit: 单次最长连续占用时长
  - advance_booking: 提前预约时间限制
  - cancel_window: 免费取消窗口时长（超时扣分）
  - approval_required: 是否需要人工审批
  - recurring_enabled: 是否支持周期重复预约

### 3. 排期查询与预约创建模块
- 按日期范围查询空闲时段矩阵
- 连续空闲块合并返回
- 事务性创建预约：冲突检测 + 规则校验
- 独占/共享资源冲突检测
- 周期预约展开与统一校验（任一失败全量回滚）

### 4. 预约管理模块
- 个人预约列表、全量预约查询（管理员）
- 免费取消窗口内自助取消
- 超时取消扣信用分
- 管理员强制取消 + 审批
- 未到场自动处理 + 信用扣减
- 预约开始前回调 URL 推送提醒

### 5. 信用与统计模块
- 用户信用分：初始100，取消/未到场/强制取消扣分，低于阈值限制预约
- 资源利用率统计
- 时段热度热力数据
- 用户预约频次排行、取消率
- 分组资源对比、全局总览看板

## 快速开始

### 环境要求
- Node.js >= 16
- PostgreSQL >= 13

### 安装
```bash
npm install
```

### 配置
复制 `.env.example` 为 `.env`，修改数据库连接和JWT密钥：
```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=booking_service
PORT=3000
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=7d
DEFAULT_CREDIT_SCORE=100
CREDIT_THRESHOLD=60
```

### 启动
```bash
# 开发模式（热重载）
npm run dev

# 生产构建
npm run build

# 生产启动
npm start
```

首次启动会自动创建管理员账号：
- 用户名: admin
- 密码: admin123
- （登录后请立即修改密码）

### API 基础路径
```
http://localhost:3000/api/v1
```

## API 文档

### 认证接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /auth/register | 用户注册 | 公开 |
| POST | /auth/login | 登录获取Token | 公开 |
| GET | /auth/profile | 获取当前用户信息 | 登录 |

### 用户管理接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /users/profile | 获取个人资料 | 登录 |
| PUT | /users/profile | 更新个人资料 | 登录 |
| PUT | /users/password | 修改密码 | 登录 |
| GET | /users | 用户列表（分页） | 管理员 |
| PUT | /users/:userId/role | 设置角色 | 管理员 |
| PUT | /users/:userId/active | 启用/禁用用户 | 管理员 |
| PUT | /users/:userId/credit | 调整信用分 | 管理员 |

### 资源分组接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /resource-groups/tree | 获取分组树 | 公开 |
| GET | /resource-groups | 分组列表 | 登录 |
| GET | /resource-groups/:id | 分组详情 | 登录 |
| POST | /resource-groups | 创建分组 | 管理员 |
| PUT | /resource-groups/:id | 更新分组 | 管理员 |
| DELETE | /resource-groups/:id | 删除分组 | 管理员 |
| PUT | /resource-groups/:id/active | 切换启用状态 | 管理员 |

### 资源管理接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /resources | 资源列表（分页） | 登录 |
| GET | /resources/:id | 资源详情 | 登录 |
| POST | /resources | 创建资源 | 管理员 |
| PUT | /resources/:id | 更新资源 | 管理员 |
| DELETE | /resources/:id | 删除资源 | 管理员 |
| PUT | /resources/:id/status | 设置资源状态 | 管理员 |

### 预约规则接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /booking-rules | 规则列表 | 登录 |
| GET | /booking-rules/:id | 规则详情 | 登录 |
| GET | /booking-rules/resource/:resourceId | 某资源所有规则 | 登录 |
| POST | /booking-rules | 创建规则 | 管理员 |
| PUT | /booking-rules/:id | 更新规则 | 管理员 |
| DELETE | /booking-rules/:id | 删除规则 | 管理员 |
| POST | /booking-rules/check | 预览规则校验 | 登录 |

### 排期查询接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /schedule/availability | 排期可用性矩阵 | 登录 |
| GET | /schedule/free-slots | 某天空闲块列表 | 登录 |

### 预约管理接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /bookings/validate | 预约预览校验 | 登录 |
| POST | /bookings | 创建预约 | 登录 |
| GET | /bookings/mine | 我的预约列表 | 登录 |
| GET | /bookings/all | 所有预约列表 | 管理员 |
| GET | /bookings/:id | 预约详情 | 登录 |
| POST | /bookings/:id/cancel | 自助取消预约 | 登录 |
| POST | /bookings/:id/force-cancel | 强制取消 | 管理员 |
| POST | /bookings/:id/approve | 审批预约 | 管理员 |
| POST | /bookings/process-no-show | 处理未到场 | 管理员 |
| POST | /bookings/send-reminders | 发送提醒 | 管理员 |

### 信用管理接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /credits/my | 我的信用分 | 登录 |
| GET | /credits/my/records | 我的信用记录 | 登录 |
| GET | /credits/records | 所有信用记录 | 管理员 |
| POST | /credits/adjust | 任意调整信用分 | 管理员 |
| POST | /credits/restore | 恢复信用分 | 管理员 |

### 统计分析接口
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | /statistics/overview | 总览看板 | 登录 |
| GET | /statistics/resource-utilization | 资源利用率列表 | 登录 |
| GET | /statistics/slot-heatmap | 时段热力数据 | 登录 |
| GET | /statistics/user-ranking | 用户预约排行 | 登录 |
| GET | /statistics/group-comparison | 分组对比 | 登录 |

### 健康检查
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /health | 系统健康检查 | 公开 |

## 统一响应格式
```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "timestamp": 1710000000000
}
```
- code=0 成功，非0失败
- 分页响应 data 包含 items, total, page, pageSize, totalPages

## 错误码
| HTTP状态码 | 说明 |
|-----------|------|
| 400 | 参数校验失败 |
| 401 | 未登录/Token无效 |
| 403 | 权限不足/信用分不足 |
| 404 | 资源不存在 |
| 409 | 预约时间冲突 |
| 422 | 业务规则校验失败 |
| 500 | 服务器内部错误 |

## 信用分规则（默认）
| 行为 | 扣分 |
|------|------|
| 超时取消（超出免费取消窗口） | -5 |
| 未到场（no_show） | -10 |
| 被管理员强制取消 | -10 |
| 信用分阈值 | < 60 禁止预约 |

## 目录结构
```
src/
├── config/           # 环境与数据库配置
├── controller/       # 控制器层
├── entity/           # TypeORM 实体类
├── middleware/       # 中间件（auth、error、validate）
├── routes/           # API 路由定义
├── service/          # 业务逻辑层
├── types/            # 类型与 DTO 定义
├── utils/            # 工具函数（日期、响应、错误）
└── app.ts            # 应用入口
```
