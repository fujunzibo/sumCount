import React, { useState } from 'react';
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
}

interface TransactionStats {
  transactions: Transaction[];
  totalCount: number;
  totalAmount: string;
  totalAmountBNB: string;
  byDate: { [date: string]: { count: number; amount: string; amountBNB: string } };
}

const API_BASE = '/api';

function App() {
  const [walletA, setWalletA] = useState('0x72Da44DC9c297fa5dc2Ce55A27E46a07715B4aF4');
  const [walletB, setWalletB] = useState('0x9E6A75b546B65E7B9D34E2c9aB8Fe224B9aA52AA');
  const [walletC, setWalletC] = useState('0x09774dED63D8CC41a835a802E21eDFeb80814d6B');
  
  const [balanceB, setBalanceB] = useState<string | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  
  const [statsAToB, setStatsAToB] = useState<TransactionStats | null>(null);
  const [loadingAToB, setLoadingAToB] = useState(false);
  
  const [statsBToC, setStatsBToC] = useState<TransactionStats | null>(null);
  const [loadingBToC, setLoadingBToC] = useState(false);
  
  const [error, setError] = useState<string | null>(null);

  const fetchBalance = async () => {
    setLoadingBalance(true);
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/balance`, { address: walletB });
      setBalanceB(response.data.balance);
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
      const response = await axios.post(`${API_BASE}/transactions/a-to-b`, {
        fromAddress: walletA,
        toAddress: walletB,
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
      const response = await axios.post(`${API_BASE}/transactions/b-to-c`, {
        fromAddress: walletB,
        toAddress: walletC,
      });
      setStatsBToC(response.data);
    } catch (err: any) {
      setError(`获取B到C交易失败: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoadingBToC(false);
    }
  };

  const fetchAll = async () => {
    await Promise.all([fetchBalance(), fetchAToB(), fetchBToC()]);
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

      <div className="button-group">
        <button onClick={fetchAll} disabled={loadingBalance || loadingAToB || loadingBToC}>
          查询所有数据
        </button>
        <button onClick={fetchBalance} disabled={loadingBalance}>
          {loadingBalance ? '查询中...' : '查询B钱包余额'}
        </button>
        <button onClick={fetchAToB} disabled={loadingAToB}>
          {loadingAToB ? '查询中...' : '查询A→B交易'}
        </button>
        <button onClick={fetchBToC} disabled={loadingBToC}>
          {loadingBToC ? '查询中...' : '查询B→C交易'}
        </button>
      </div>

      {balanceB !== null && (
        <div className="balance-section">
          <h2>钱包B余额</h2>
          <div className="balance-value">{parseFloat(balanceB).toFixed(6)} BNB</div>
        </div>
      )}

      {statsAToB && (
        <div className="stats-section">
          <h2>A → B 资金流统计</h2>
          <div className="stats-summary">
            <div className="stat-card">
              <h3>总交易次数</h3>
              <div className="value">{statsAToB.totalCount}</div>
            </div>
            <div className="stat-card">
              <h3>总金额 (BNB)</h3>
              <div className="value">{parseFloat(statsAToB.totalAmountBNB).toFixed(6)}</div>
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
              <h3>按日期统计 - 交易金额 (BNB)</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartDataAToB}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="amount" stroke="#764ba2" strokeWidth={2} name="金额 (BNB)" />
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
                    <th>金额 (BNB)</th>
                    <th>区块号</th>
                  </tr>
                </thead>
                <tbody>
                  {statsAToB.transactions.map((tx) => (
                    <tr key={tx.hash}>
                      <td>{tx.date}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.9em' }}>
                        {tx.hash.substring(0, 20)}...
                      </td>
                      <td>{parseFloat(tx.valueBNB).toFixed(6)}</td>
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
              <h3>总金额 (BNB)</h3>
              <div className="value">{parseFloat(statsBToC.totalAmountBNB).toFixed(6)}</div>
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
              <h3>按日期统计 - 交易金额 (BNB)</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartDataBToC}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="amount" stroke="#764ba2" strokeWidth={2} name="金额 (BNB)" />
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
                    <th>金额 (BNB)</th>
                    <th>区块号</th>
                  </tr>
                </thead>
                <tbody>
                  {statsBToC.transactions.map((tx) => (
                    <tr key={tx.hash}>
                      <td>{tx.date}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.9em' }}>
                        {tx.hash.substring(0, 20)}...
                      </td>
                      <td>{parseFloat(tx.valueBNB).toFixed(6)}</td>
                      <td>{tx.blockNumber.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(loadingAToB || loadingBToC || loadingBalance) && (
        <div className="loading">数据加载中...</div>
      )}
    </div>
  );
}

export default App;

