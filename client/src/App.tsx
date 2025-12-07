import { useState } from 'react';
import axios from 'axios';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface Transaction {
  hash: string;
  from: string;
  to: string;
  value: string;
  valueBNB: string;
  timestamp: number;
  date: string;
  blockNumber: number;
  fee: string;
  feeBNB: string;
  // BEP-20 代币相关字段
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
  contractAddress?: string;
  valueFormatted?: string;
}

interface TransactionStats {
  transactions: Transaction[];
  totalCount: number;
  totalAmount: string;
  totalAmountBNB: string;
  totalFee: string;
  totalFeeBNB: string;
  byDate: { [date: string]: { count: number; amount: string; amountBNB: string; fee: string; feeBNB: string } };
}

const API_BASE = '/api';

function App() {
  const [walletA, setWalletA] = useState('0x72Da44DC9c297fa5dc2Ce55A27E46a07715B4aF4');
  const [walletB, setWalletB] = useState('0x9E6A75b546B65E7B9D34E2c9aB8Fe224B9aA52AA');
  const [walletC, setWalletC] = useState('0x09774dED63D8CC41a835a802E21eDFeb80814d6B');
  
  interface TokenBalance {
    contractAddress: string;
    tokenSymbol: string;
    tokenName: string;
    tokenDecimal: string;
    balance: string;
    balanceFormatted: string;
    chain?: string; // 链标识：'BSC' 或 'Ethereum'
  }
  
  const [balanceB, setBalanceB] = useState<TokenBalance[] | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  
  const [statsAToB, setStatsAToB] = useState<TransactionStats | null>(null);
  const [loadingAToB, setLoadingAToB] = useState(false);
  
  const [statsBToC, setStatsBToC] = useState<TransactionStats | null>(null);
  const [loadingBToC, setLoadingBToC] = useState(false);
  
  // 日期范围选择
  const [startDateAToB, setStartDateAToB] = useState('');
  const [endDateAToB, setEndDateAToB] = useState('');
  const [startDateBToC, setStartDateBToC] = useState('');
  const [endDateBToC, setEndDateBToC] = useState('');
  
  const [error, setError] = useState<string | null>(null);

  const fetchBalance = async () => {
    setLoadingBalance(true);
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/balance`, { 
        address: walletB,
        chain: 'all' // 查询所有链（BSC 和 Ethereum）
      });
      setBalanceB(response.data.tokens || []);
    } catch (err: any) {
      setError(`获取余额失败: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoadingBalance(false);
    }
  };

  const fetchAToB = async () => {
    setLoadingAToB(true);
    setError(null);
    try {
      const requestBody: any = {
        fromAddress: walletA,
        toAddress: walletB,
      };
      
      // 如果指定了日期范围，添加到请求中
      if (startDateAToB) {
        requestBody.startDate = startDateAToB;
      }
      if (endDateAToB) {
        requestBody.endDate = endDateAToB;
      }
      
      const response = await axios.post(`${API_BASE}/transactions/a-to-b`, requestBody, {
        timeout: 300000, // 5分钟超时
      });
      setStatsAToB(response.data);
    } catch (err: any) {
      setError(`获取A到B交易失败: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoadingAToB(false);
    }
  };

  const fetchBToC = async () => {
    setLoadingBToC(true);
    setError(null);
    try {
      const requestBody: any = {
        fromAddress: walletB,
        toAddress: walletC,
      };
      
      // 如果指定了日期范围，添加到请求中
      if (startDateBToC) {
        requestBody.startDate = startDateBToC;
      }
      if (endDateBToC) {
        requestBody.endDate = endDateBToC;
      }
      
      const response = await axios.post(`${API_BASE}/transactions/b-to-c`, requestBody, {
        timeout: 300000, // 5分钟超时
      });
      setStatsBToC(response.data);
    } catch (err: any) {
      setError(`获取B到C交易失败: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoadingBToC(false);
    }
  };

  // 准备图表数据
  const prepareChartData = (stats: TransactionStats | null) => {
    if (!stats) return [];
    
    return Object.entries(stats.byDate)
      .map(([date, data]) => ({
        date,
        count: data.count,
        amount: parseFloat(data.amountBNB),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  const chartDataAToB = prepareChartData(statsAToB);
  const chartDataBToC = prepareChartData(statsBToC);

  return (
    <div className="container">
      <h1>BSC钱包资金流统计系统</h1>

      {error && <div className="error">{error}</div>}

      <div className="wallet-inputs">
        <div className="input-group">
          <label>钱包A地址:</label>
          <input
            type="text"
            value={walletA}
            onChange={(e) => setWalletA(e.target.value)}
            placeholder="输入钱包A地址"
          />
        </div>
        <div className="input-group">
          <label>钱包B地址:</label>
          <input
            type="text"
            value={walletB}
            onChange={(e) => setWalletB(e.target.value)}
            placeholder="输入钱包B地址"
          />
        </div>
        <div className="input-group">
          <label>钱包C地址:</label>
          <input
            type="text"
            value={walletC}
            onChange={(e) => setWalletC(e.target.value)}
            placeholder="输入钱包C地址"
          />
        </div>
      </div>

      <div className="query-section">
        <h2>A → B 交易查询</h2>
        <div className="date-range-group">
          <div className="input-group">
            <label>开始日期:</label>
            <input
              type="date"
              value={startDateAToB}
              onChange={(e) => setStartDateAToB(e.target.value)}
              placeholder="选择开始日期（可选）"
            />
          </div>
          <div className="input-group">
            <label>结束日期:</label>
            <input
              type="date"
              value={endDateAToB}
              onChange={(e) => setEndDateAToB(e.target.value)}
              placeholder="选择结束日期（可选）"
            />
          </div>
          <button onClick={fetchAToB} disabled={loadingAToB}>
            {loadingAToB ? '查询中...' : '查询A→B交易'}
          </button>
        </div>
      </div>

      <div className="query-section">
        <h2>B → C 交易查询</h2>
        <div className="date-range-group">
          <div className="input-group">
            <label>开始日期:</label>
            <input
              type="date"
              value={startDateBToC}
              onChange={(e) => setStartDateBToC(e.target.value)}
              placeholder="选择开始日期（可选）"
            />
          </div>
          <div className="input-group">
            <label>结束日期:</label>
            <input
              type="date"
              value={endDateBToC}
              onChange={(e) => setEndDateBToC(e.target.value)}
              placeholder="选择结束日期（可选）"
            />
          </div>
          <button onClick={fetchBToC} disabled={loadingBToC}>
            {loadingBToC ? '查询中...' : '查询B→C交易'}
          </button>
        </div>
      </div>

      {statsAToB && (
        <div className="stats-section">
          <h2>A → B 资金流统计</h2>
          <div className="stats-summary">
            <div className="stat-card">
              <h3>总交易次数</h3>
              <div className="value">{statsAToB.totalCount}</div>
            </div>
            <div className="stat-card">
              <h3>总代币数量</h3>
              <div className="value">{parseFloat(statsAToB.totalAmountBNB).toFixed(6)}</div>
            </div>
            <div className="stat-card">
              <h3>总交易费用 (BNB)</h3>
              <div className="value">{parseFloat(statsAToB.totalFeeBNB).toFixed(8)}</div>
            </div>
          </div>

          {chartDataAToB.length > 0 && (
            <div className="chart-container">
              <h3>按日期统计 - 交易次数</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartDataAToB}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="count" fill="#667eea" name="交易次数" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {chartDataAToB.length > 0 && (
            <div className="chart-container">
              <h3>按日期统计 - 交易金额</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartDataAToB}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="amount" stroke="#764ba2" strokeWidth={2} name="代币数量" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {statsAToB.transactions.length > 0 && (
            <div className="table-container">
              <h3>交易明细</h3>
              <table>
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>交易哈希</th>
                    <th>代币符号</th>
                    <th>代币数量</th>
                    <th>交易费用 (BNB)</th>
                    <th>区块号</th>
                  </tr>
                </thead>
                <tbody>
                  {statsAToB.transactions.map((tx) => (
                    <tr key={tx.hash}>
                      <td>{tx.date}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.9em', wordBreak: 'break-all' }}>
                        {tx.hash}
                      </td>
                      <td style={{ fontWeight: 'bold' }}>{tx.tokenSymbol || 'UNKNOWN'}</td>
                      <td style={{ fontFamily: 'monospace' }}>{parseFloat(tx.valueBNB).toFixed(6)}</td>
                      <td style={{ fontFamily: 'monospace' }}>{parseFloat(tx.feeBNB).toFixed(8)}</td>
                      <td>{tx.blockNumber.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {statsBToC && (
        <div className="stats-section">
          <h2>B → C 资金流统计</h2>
                  <div className="stats-summary">
                    <div className="stat-card">
                      <h3>总交易次数</h3>
                      <div className="value">{statsBToC.totalCount}</div>
                    </div>
                    <div className="stat-card">
                      <h3>总代币数量</h3>
                      <div className="value">{parseFloat(statsBToC.totalAmountBNB).toFixed(6)}</div>
                    </div>
                    <div className="stat-card">
                      <h3>总交易费用 (BNB)</h3>
                      <div className="value">{parseFloat(statsBToC.totalFeeBNB).toFixed(6)}</div>
                    </div>
                  </div>

          {chartDataBToC.length > 0 && (
            <div className="chart-container">
              <h3>按日期统计 - 交易次数</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartDataBToC}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="count" fill="#667eea" name="交易次数" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {chartDataBToC.length > 0 && (
            <div className="chart-container">
              <h3>按日期统计 - 交易金额</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartDataBToC}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="amount" stroke="#764ba2" strokeWidth={2} name="代币数量" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {statsBToC.transactions.length > 0 && (
            <div className="table-container">
              <h3>交易明细</h3>
              <table>
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>交易哈希</th>
                    <th>代币符号</th>
                    <th>代币数量</th>
                    <th>交易费用 (BNB)</th>
                    <th>区块号</th>
                  </tr>
                </thead>
                <tbody>
                  {statsBToC.transactions.map((tx) => (
                    <tr key={tx.hash}>
                      <td>{tx.date}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.9em', wordBreak: 'break-all' }}>
                        {tx.hash}
                      </td>
                      <td style={{ fontWeight: 'bold' }}>{tx.tokenSymbol || 'UNKNOWN'}</td>
                      <td style={{ fontFamily: 'monospace' }}>{parseFloat(tx.valueBNB).toFixed(6)}</td>
                      <td style={{ fontFamily: 'monospace' }}>{parseFloat(tx.feeBNB).toFixed(8)}</td>
                      <td>{tx.blockNumber.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="button-group" style={{ marginTop: '15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <button onClick={fetchBalance} disabled={loadingBalance}>
            {loadingBalance ? '查询中...' : '查询B钱包所有资产余额'}
          </button>
        </div>
        {balanceB !== null && balanceB.length > 0 && (
          <div className="table-container" style={{ marginTop: '8px' }}>
            <table>
              <thead>
                <tr>
                  <th>链</th>
                  <th>代币符号</th>
                  <th>代币名称</th>
                  <th>余额</th>
                </tr>
              </thead>
              <tbody>
                {balanceB.map((token, index) => (
                  <tr key={token.contractAddress || index}>
                    <td style={{ fontWeight: 'bold', color: token.chain === 'BSC' ? '#F3BA2F' : '#627EEA' }}>
                      {token.chain || 'Unknown'}
                    </td>
                    <td style={{ fontWeight: 'bold' }}>{token.tokenSymbol}</td>
                    <td>{token.tokenName}</td>
                    <td style={{ fontFamily: 'monospace' }}>{parseFloat(token.balanceFormatted).toFixed(6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {balanceB !== null && balanceB.length === 0 && (
          <div style={{ marginTop: '8px', color: '#666' }}>
            该地址没有代币余额
          </div>
        )}
      </div>

      {(loadingAToB || loadingBToC || loadingBalance) && (
        <div className="loading">数据加载中...</div>
      )}
    </div>
  );
}

export default App;

