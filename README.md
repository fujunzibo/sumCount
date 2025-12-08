# BSC钱包资金流统计系统

这是一个用于统计币安智能链（Binance Smart Chain, BSC）上三个钱包之间资金流的Web应用系统。

## 功能特性

- ✅ **A → B 资金流统计**：统计钱包A向钱包B转账的记录
  - 按日期统计交易次数和金额
  - 总交易次数和总金额统计
  - 交易明细表格
  - 图表可视化展示（柱状图和折线图）

- ✅ **B → C 资金流统计**：统计钱包B向钱包C转账的记录
  - 按日期统计交易次数和金额
  - 总交易次数和总金额统计
  - 交易明细表格
  - 图表可视化展示（柱状图和折线图）

- ✅ **钱包B余额查询**：实时获取钱包B的BNB余额

- ✅ **自定义钱包地址**：支持修改A、B、C三个钱包地址

## 技术栈

### 后端
- Node.js + Express
- TypeScript
- ethers.js (连接BSC网络)

### 前端
- React + TypeScript
- Vite (构建工具)
- Recharts (图表库)
- Axios (HTTP客户端)

## 安装步骤

### 1. 安装依赖

在项目根目录运行：

```bash
npm run install:all
```

或者分别安装：

```bash
# 安装根目录依赖
npm install

# 安装后端依赖
cd server
npm install

# 安装前端依赖
cd ../client
npm install
```

### 2. 启动开发服务器

在项目根目录运行：

```bash
npm run dev
```

这将同时启动：
- 后端服务器：http://localhost:5000
- 前端开发服务器：http://localhost:3000

或者分别启动：

```bash
# 启动后端（新终端）
cd server
npm run dev

# 启动前端（新终端）
cd client
npm run dev
```

### 3. 访问应用

打开浏览器访问：http://localhost:3000

## 使用说明

1. **输入钱包地址**：
   - 系统默认已填入三个钱包地址
   - 可以修改任意钱包地址

2. **查询数据**：
   - 点击"查询所有数据"按钮，一次性获取所有统计信息
   - 或分别点击各个按钮查询特定数据：
     - "查询B钱包余额"：获取钱包B的当前BNB余额
     - "查询A→B交易"：获取A向B转账的统计
     - "查询B→C交易"：获取B向C转账的统计

3. **查看统计结果**：
   - **总览卡片**：显示总交易次数和总金额
   - **图表展示**：
     - 柱状图：按日期显示交易次数
     - 折线图：按日期显示交易金额（BNB）
   - **交易明细表**：显示所有交易的详细信息

## 项目结构

```
bsc-wallet-flow-tracker/
├── server/                 # 后端服务
│   ├── src/
│   │   ├── index.ts       # Express服务器入口
│   │   └── bscService.ts  # BSC区块链服务
│   ├── package.json
│   └── tsconfig.json
├── client/                 # 前端应用
│   ├── src/
│   │   ├── App.tsx        # 主应用组件
│   │   ├── main.tsx       # 入口文件
│   │   └── index.css      # 样式文件
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── package.json           # 根目录配置
└── README.md
```

## API接口

### 获取A到B的交易记录
```
POST /api/transactions/a-to-b
Body: {
  "fromAddress": "0x...",
  "toAddress": "0x...",
  "startBlock": 可选,
  "endBlock": 可选
}
```

### 获取B到C的交易记录
```
POST /api/transactions/b-to-c
Body: {
  "fromAddress": "0x...",
  "toAddress": "0x...",
  "startBlock": 可选,
  "endBlock": 可选
}
```

### 获取钱包余额
```
POST /api/balance
Body: {
  "address": "0x..."
}
```

## 注意事项

1. **查询性能**：由于BSC链上数据量巨大，查询大量区块可能需要较长时间。系统默认查询最近50000个区块（约2-3周的数据）。

2. **RPC限制**：免费的公网RPC节点可能有速率限制。如果遇到查询失败，可以：
   - 等待一段时间后重试
   - 使用自己的BSC RPC节点（修改`server/src/bscService.ts`中的`BSC_RPC_URL`）

3. **数据准确性**：系统查询的是原生BNB转账。如果涉及代币转账，需要使用代币合约地址进行查询。

## 生产环境部署

### 构建前端
```bash
cd client
npm run build
```

构建产物在 `client/dist` 目录。

### 构建后端
```bash
cd server
npm run build
```

构建产物在 `server/dist` 目录。

### 启动生产服务器
```bash
cd server
npm start
```

## 许可证

MIT



