import express from 'express';
import cors from 'cors';
import { getTransactions, getBalance } from './bscService';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// BSC主网RPC端点
const BSC_RPC_URL = 'https://bsc-dataseed1.binance.org/';

interface TransactionQuery {
  fromAddress: string;
  toAddress: string;
  startBlock?: number;
  endBlock?: number;
  startDate?: string; // YYYY-MM-DD格式
  endDate?: string; // YYYY-MM-DD格式
}

// 获取A到B的交易记录
app.post('/api/transactions/a-to-b', async (req, res) => {
  try {
    const { fromAddress, toAddress, startBlock, endBlock, startDate, endDate } = req.body as TransactionQuery;
    
    if (!fromAddress || !toAddress) {
      return res.status(400).json({ error: 'fromAddress and toAddress are required' });
    }

    const transactions = await getTransactions(fromAddress, toAddress, startBlock, endBlock, startDate, endDate);
    res.json(transactions);
  } catch (error: any) {
    console.error('Error fetching A to B transactions:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// 获取B到C的交易记录
app.post('/api/transactions/b-to-c', async (req, res) => {
  try {
    const { fromAddress, toAddress, startBlock, endBlock, startDate, endDate } = req.body as TransactionQuery;
    
    if (!fromAddress || !toAddress) {
      return res.status(400).json({ error: 'fromAddress and toAddress are required' });
    }

    const transactions = await getTransactions(fromAddress, toAddress, startBlock, endBlock, startDate, endDate);
    res.json(transactions);
  } catch (error: any) {
    console.error('Error fetching B to C transactions:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// 获取钱包所有BEP-20代币余额
app.post('/api/balance', async (req, res) => {
  try {
    const { address } = req.body;
    
    if (!address) {
      return res.status(400).json({ error: 'address is required' });
    }

    console.log(`查询所有BEP-20代币余额: ${address}`);
    const tokenBalances = await getBalance(address);
    console.log(`余额查询成功: 找到 ${tokenBalances.length} 种代币`);
    res.json({ address, tokens: tokenBalances });
  } catch (error: any) {
    console.error('Error fetching token balances:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: error.message || 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

