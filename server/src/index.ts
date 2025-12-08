import express from 'express';
import cors from 'cors';
import { getTransactions, getBalance, getTransactionByHash, getTokenBalance } from './bscService';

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
  contractAddress?: string; // 代币合约地址（可选，用于过滤特定代币的交易）
}

// 获取A到B的交易记录
app.post('/api/transactions/a-to-b', async (req, res) => {
  try {
    const { fromAddress, toAddress, startBlock, endBlock, startDate, endDate, contractAddress } = req.body as TransactionQuery;
    
    console.log(`[A→B] 收到查询请求: fromAddress=${fromAddress}, toAddress=${toAddress}, contractAddress=${contractAddress || '无'}, startDate=${startDate || '无'}, endDate=${endDate || '无'}`);
    
    if (!fromAddress || !toAddress) {
      return res.status(400).json({ error: 'fromAddress and toAddress are required' });
    }

    const transactions = await getTransactions(fromAddress, toAddress, startBlock, endBlock, startDate, endDate, contractAddress);
    console.log(`[A→B] 查询完成: 返回 ${transactions.totalCount} 笔交易`);
    res.json(transactions);
  } catch (error: any) {
    console.error('[A→B] Error fetching A to B transactions:', error);
    console.error('[A→B] Error stack:', error.stack);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// 获取B到C的交易记录
app.post('/api/transactions/b-to-c', async (req, res) => {
  try {
    const { fromAddress, toAddress, startBlock, endBlock, startDate, endDate, contractAddress } = req.body as TransactionQuery;
    
    console.log(`[B→C] 收到查询请求: fromAddress=${fromAddress}, toAddress=${toAddress}, contractAddress=${contractAddress || '无'}, startDate=${startDate || '无'}, endDate=${endDate || '无'}`);
    
    if (!fromAddress || !toAddress) {
      return res.status(400).json({ error: 'fromAddress and toAddress are required' });
    }

    const transactions = await getTransactions(fromAddress, toAddress, startBlock, endBlock, startDate, endDate, contractAddress);
    console.log(`[B→C] 查询完成: 返回 ${transactions.totalCount} 笔交易`);
    res.json(transactions);
  } catch (error: any) {
    console.error('[B→C] Error fetching B to C transactions:', error);
    console.error('[B→C] Error stack:', error.stack);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// 获取钱包所有代币余额（只支持 BSC 链）
app.post('/api/balance', async (req, res) => {
  try {
    const { address, chain } = req.body; // chain: 'bsc' (其他链将被忽略)
    
    if (!address) {
      return res.status(400).json({ error: 'address is required' });
    }

    const chainToQuery = chain || 'bsc'; // 默认只查询 BSC 链
    console.log(`查询代币余额: ${address}, 链: ${chainToQuery} (只支持 BSC)`);
    const tokenBalances = await getBalance(address, chainToQuery);
    console.log(`余额查询完成: 找到 ${tokenBalances.length} 种代币`);
    
    // 即使返回空数组，也正常响应（可能是地址没有代币）
    res.json({ 
      address, 
      chain: 'bsc', // 始终返回 BSC，因为只支持 BSC 链
      tokens: tokenBalances,
      count: tokenBalances.length
    });
  } catch (error: any) {
    console.error('Error fetching token balances:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: error.message || 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// 通过交易哈希查询交易详情
app.post('/api/transaction', async (req, res) => {
  try {
    const { txHash } = req.body;
    
    if (!txHash) {
      return res.status(400).json({ error: 'txHash is required' });
    }

    console.log(`查询交易详情: ${txHash}`);
    const transaction = await getTransactionByHash(txHash);
    res.json({ txHash, transaction });
  } catch (error: any) {
    console.error('Error fetching transaction:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: error.message || 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// 查询钱包中特定代币的余额
app.post('/api/token-balance', async (req, res) => {
  try {
    const { address, contractAddress } = req.body;
    
    if (!address) {
      return res.status(400).json({ error: 'address is required' });
    }
    
    if (!contractAddress) {
      return res.status(400).json({ error: 'contractAddress is required' });
    }

    console.log(`查询特定代币余额: 地址=${address}, 合约=${contractAddress}`);
    const tokenBalance = await getTokenBalance(address, contractAddress);
    
    if (tokenBalance === null) {
      res.json({ 
        address, 
        contractAddress, 
        balance: null,
        message: 'Token balance is 0 or token not found'
      });
    } else {
      res.json({ address, contractAddress, balance: tokenBalance });
    }
  } catch (error: any) {
    console.error('Error fetching token balance:', error);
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

