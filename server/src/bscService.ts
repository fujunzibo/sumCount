import { ethers } from 'ethers';
import axios from 'axios';
import http from 'http';
import https from 'https';
import Moralis from 'moralis';
import { EvmChain } from '@moralisweb3/common-evm-utils';

// BSCScan API配置 (V2) - 使用 etherscan.io 域名（免费 API 只支持以太坊链）
const BSCSCAN_API_KEY = 'Z7J6X53SBVTZYBR5QSXPQQHNF3165ECZAE';
const BSCSCAN_API_URL = 'https://api.etherscan.io/v2/api';

// BSCScan 官方 API（用于查询 BSC 链）
const BSCSCAN_BSC_API_URL = 'https://api.bscscan.com/api';

// Infura API Key（用于查询 BSC 及其他 EVM 网络）
const INFURA_API_KEY = '1f0e77e2c95144378e97b482301890ee';

// Alchemy API Key（用于查询 BSC 及其他 EVM 网络）
const ALCHEMY_API_KEY = 'HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5';

// Moralis API Key（用于查询 BSC 及其他 EVM 网络）
const MORALIS_API_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IjQwZmNhNTE0LTljN2EtNDlkYS1hNTBlLTBlZWIwMjQ5MjE5NiIsIm9yZ0lkIjoiMzk1MzcyIiwidXNlcklkIjoiNDA2Mjc2IiwidHlwZUlkIjoiZmQ4MTQ0ZmQtNWMyMC00YTQ2LTk5MjgtOTZkZWY5OTVjNDljIiwidHlwZSI6IlBST0pFQ1QiLCJpYXQiOjE3MTc3MTc2NDUsImV4cCI6NDg3MzQ3NzY0NX0.jmNaYRZWArKrsodF4mGREbGYsoRbTr2OKK9Crf3u7SE';

// 初始化 Moralis（延迟初始化，只在第一次使用时初始化）
let moralisInitialized = false;
let moralisInitFailed = false;
async function ensureMoralisInitialized() {
  if (moralisInitFailed) {
    throw new Error('Moralis 初始化已失败，跳过使用');
  }
  
  if (!moralisInitialized) {
    try {
      console.log('正在初始化 Moralis...');
      await Moralis.start({
        apiKey: MORALIS_API_KEY,
      });
      moralisInitialized = true;
      console.log('Moralis 初始化成功');
    } catch (error: any) {
      moralisInitFailed = true;
      console.error('Moralis 初始化失败:', error.message);
      if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT') {
        console.error('Moralis 连接错误，可能是网络问题或服务不可用');
      }
      if (error.stack) {
        console.error('Moralis 初始化错误堆栈:', error.stack.substring(0, 500));
      }
      throw error;
    }
  }
}
const MORALIS_API_URL = 'https://deep-index.moralis.io/api/v2.2';

// 支持的 EVM 链配置（参考 Uniswap 的多链支持）
const EVM_CHAINS = {
  ethereum: {
    name: 'Ethereum',
    chainId: 1,
    rpcUrls: [
      `https://mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://eth.llamarpc.com',
      'https://rpc.ankr.com/eth',
      'https://ethereum.publicnode.com',
    ],
    apiUrl: 'https://api.etherscan.io/api',
    explorer: 'https://etherscan.io',
  },
  bsc: {
    name: 'BSC',
    chainId: 56,
    rpcUrls: [
      // 尝试使用 Alchemy（虽然 Alchemy 官方不支持 BSC，但尝试使用）
      // 如果失败会自动回退到其他 RPC
      `https://bsc-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`,
      'https://bsc.drpc.org',
      'https://rpc-bsc.48.club',
      'https://public-bsc-mainnet.fastnode.io',
      'https://bsc-dataseed1.binance.org/',
    ],
    apiUrl: 'https://api.bscscan.com/api',
    explorer: 'https://bscscan.com',
  },
  polygon: {
    name: 'Polygon',
    chainId: 137,
    rpcUrls: [
      `https://polygon-mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://polygon.llamarpc.com',
      'https://rpc.ankr.com/polygon',
      'https://polygon-rpc.com',
    ],
    apiUrl: 'https://api.polygonscan.com/api',
    explorer: 'https://polygonscan.com',
  },
  arbitrum: {
    name: 'Arbitrum',
    chainId: 42161,
    rpcUrls: [
      `https://arbitrum-mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://arbitrum.llamarpc.com',
      'https://rpc.ankr.com/arbitrum',
      'https://arb1.arbitrum.io/rpc',
    ],
    apiUrl: 'https://api.arbiscan.io/api',
    explorer: 'https://arbiscan.io',
  },
  optimism: {
    name: 'Optimism',
    chainId: 10,
    rpcUrls: [
      `https://optimism-mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://optimism.llamarpc.com',
      'https://rpc.ankr.com/optimism',
      'https://mainnet.optimism.io',
    ],
    apiUrl: 'https://api-optimistic.etherscan.io/api',
    explorer: 'https://optimistic.etherscan.io',
  },
  avalanche: {
    name: 'Avalanche',
    chainId: 43114,
    rpcUrls: [
      `https://avalanche-mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://avalanche.public-rpc.com',
      'https://rpc.ankr.com/avalanche',
      'https://api.avax.network/ext/bc/C/rpc',
    ],
    apiUrl: 'https://api.snowtrace.io/api',
    explorer: 'https://snowtrace.io',
  },
  base: {
    name: 'Base',
    chainId: 8453,
    rpcUrls: [
      `https://base-mainnet.infura.io/v3/${INFURA_API_KEY}`,
      'https://base.llamarpc.com',
      'https://rpc.ankr.com/base',
      'https://mainnet.base.org',
    ],
    apiUrl: 'https://api.basescan.org/api',
    explorer: 'https://basescan.org',
  },
};

// BSC主网RPC端点列表（多个备选节点，优先使用更稳定的节点）
const BSC_RPC_URLS = [
  'https://bsc.drpc.org',  // dRPC - 高性能RPC服务
  'https://rpc-bsc.48.club',  // 48.club RPC
  'https://public-bsc-mainnet.fastnode.io',  // FastNode公共节点
  'https://bsc-dataseed1.binance.org/',
  'https://bsc-dataseed2.binance.org/',
  'https://bsc-dataseed3.binance.org/',
  'https://bsc-dataseed4.binance.org/',
  'https://bsc-dataseed1.defibit.io/',
  'https://bsc-dataseed1.ninicoin.io/',
  'https://1rpc.io/bnb',
  'https://bsc.publicnode.com',
];

// BSC WebSocket RPC 端点
const BSC_WS_RPC_URL = 'wss://bsc.callstaticrpc.com';

// ERC-20 标准 ABI（用于查询代币余额和信息）
const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
];

/**
 * 调用BSCScan API V2（使用 axios，支持更好的超时控制和重试）
 */
async function callBSCScanAPI(params: Record<string, string>, chainid: string = '1'): Promise<any> {
  const url = new URL(BSCSCAN_API_URL);
  // BSCScan API V2 需要 chainid 参数
  url.searchParams.append('chainid', chainid);
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.append(key, value);
  });
  url.searchParams.append('apikey', BSCSCAN_API_KEY);

  const apiUrl = url.toString();
  console.log(`调用BSCScan API V2: ${params.module}.${params.action} (地址: ${params.address || 'N/A'})`);
  console.log(`API URL: ${apiUrl.replace(BSCSCAN_API_KEY, '***')}`); // 隐藏API key在日志中

  // 使用 axios，设置更长的超时时间（60秒）和连接超时（30秒）
  const maxRetries = 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get(apiUrl, {
        timeout: 60000, // 60秒总超时
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        // 增加连接超时时间
        httpAgent: new http.Agent({ 
          keepAlive: true,
          timeout: 30000, // 30秒连接超时
        }),
        httpsAgent: new https.Agent({ 
          keepAlive: true,
          timeout: 30000, // 30秒连接超时
        }),
      });

      const data = response.data;
      
      // proxy 模块返回 JSON-RPC 格式：{jsonrpc: "2.0", id: 1, result: ...}
      if (data.jsonrpc === '2.0') {
        // 这是 proxy API 的响应格式
        console.log(`BSCScan API V2 Proxy响应: jsonrpc=${data.jsonrpc}, result=${data.result ? 'exists' : 'null'}`);
        return data; // 返回完整的 JSON-RPC 响应
      }
      
      console.log(`BSCScan API V2响应: status=${data.status}, message=${data.message}`);
      
      // BSCScan API V2返回格式：{status: "0"或"1", message: "OK"或错误信息, result: ...}
      // status=1, message=OK 才是正常情况
      if (data.status === '0') {
        const errorMsg = data.message || 'BSCScan API error';
        
        // 对于某些查询，status=0 且 message 包含 "No transactions found" 是正常情况（表示没有数据）
        // 但对于其他情况，status=0 表示错误
        if (errorMsg.toLowerCase().includes('no transactions found') || 
            errorMsg.toLowerCase().includes('no transaction found')) {
          // "No transactions found" 对于查询列表来说是正常情况（没有数据），返回空数组
          console.log(`BSCScan API V2: 未找到交易（正常情况，${params.action}）`);
          // 根据不同的 action 返回不同的默认值
          if (params.action === 'balance' || params.action === 'tokenbalance') {
            return '0';
          }
          return [];
        }
        
        // 对于 tokenbalance，如果余额为0，可能返回 status=0 但 result="0"，这是正常情况
        if (params.action === 'tokenbalance' && (data.result === '0' || data.result === 0)) {
          console.log('BSCScan API V2: 代币余额为0（正常情况）');
          return '0';
        }
        
        // 其他 status=0 的情况都是错误
        // 如果result是字符串，可能是错误详情
        if (typeof data.result === 'string' && data.result) {
          console.error(`BSCScan API V2错误详情: status=${data.status}, message=${errorMsg}, result=${data.result}`);
          throw new Error(`${errorMsg}: ${data.result}`);
        }
        console.error(`BSCScan API V2错误: status=${data.status}, message=${errorMsg}, result=${JSON.stringify(data.result)}`);
        throw new Error(errorMsg);
      }
      
      // 检查result是否为数组或有效数据
      if (data.result === null || data.result === undefined) {
        console.warn('BSCScan API V2返回null结果');
        // 根据不同的 action 返回不同的默认值
        // balance 查询应该返回 "0" 字符串，txlist 应该返回空数组
        if (params.action === 'balance') {
          return '0';
        }
        return [];
      }
      
      return data.result;
    } catch (error: any) {
      lastError = error;
      
      // 处理 axios 错误
      if (error.response) {
        // API 返回了错误响应
        const status = error.response.status;
        const statusText = error.response.statusText;
        const responseData = error.response.data;
        console.error(`BSCScan API V2 HTTP错误: status=${status}, statusText=${statusText}`);
        console.error(`响应数据:`, typeof responseData === 'string' ? responseData.substring(0, 200) : JSON.stringify(responseData).substring(0, 200));
        
        // 如果是 5xx 错误，可以重试
        if (status >= 500 && attempt < maxRetries) {
          const waitTime = attempt * 1000;
          console.warn(`BSCScan API V2服务器错误 (尝试 ${attempt}/${maxRetries}): ${status}，${waitTime}ms 后重试...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        
        throw new Error(`BSCScan API HTTP错误: ${status} ${statusText}`);
      }
      
      const isTimeout = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' || error.message?.includes('timeout');
      const isConnectionError = error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ECONNRESET';
      
      if (attempt < maxRetries && (isTimeout || isConnectionError)) {
        const waitTime = attempt * 1000; // 递增等待时间：1秒、2秒、3秒
        console.warn(`BSCScan API V2调用失败 (尝试 ${attempt}/${maxRetries}): ${error.message}，${waitTime}ms 后重试...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        continue;
      }
      
      // 最后一次尝试失败，或者不是超时/连接错误
      console.error(`BSCScan API V2调用失败:`, {
        message: error.message,
        code: error.code,
        response: error.response?.status,
        stack: error.stack?.substring(0, 500),
      });
      throw new Error(`BSCScan API调用失败: ${error.message}`);
    }
  }

  // 所有重试都失败
  throw new Error(`BSCScan API调用失败（已重试 ${maxRetries} 次）: ${lastError?.message || 'Unknown error'}`);
}

/**
 * 调用指定链的区块浏览器 API
 */
async function callChainExplorerAPI(chainKey: string, params: Record<string, string>): Promise<any> {
  const chain = EVM_CHAINS[chainKey as keyof typeof EVM_CHAINS];
  if (!chain) {
    throw new Error(`不支持的链: ${chainKey}`);
  }
  
  // 对于以太坊链，使用 V2 API 和 chainid=1（免费 API 要求）
  if (chainKey === 'ethereum') {
    return callBSCScanAPI(params, '1');
  }
  
  // 对于 BSC 链，使用 BSCScan 的 BSC API
  if (chainKey === 'bsc') {
    const url = new URL(BSCSCAN_BSC_API_URL);
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, value);
    });
    url.searchParams.append('apikey', BSCSCAN_API_KEY);

    const apiUrl = url.toString();
    console.log(`调用 BSC API: ${params.module}.${params.action} (地址: ${params.address || 'N/A'})`);

    const maxRetries = 3;
    let lastError: any = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios.get(apiUrl, {
          timeout: 60000,
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
          httpAgent: new http.Agent({ 
            keepAlive: true,
            timeout: 30000,
          }),
          httpsAgent: new https.Agent({ 
            keepAlive: true,
            timeout: 30000,
          }),
        });

        const data = response.data;
        console.log(`BSC API响应: status=${data.status}, message=${data.message}, result=${data.result ? (typeof data.result === 'string' ? data.result.substring(0, 50) : JSON.stringify(data.result).substring(0, 50)) : 'null'}`);
        
        if (data.status === '0') {
          // 检查是否是"没有找到交易"的情况
          if (data.message && data.message.includes('No transactions found')) {
            console.log(`BSC API: 没有找到交易记录`);
            return [];
          }
          // 对于 tokenbalance 查询，如果余额为 0，可能返回 status=0 但 result="0"
          if (params.action === 'tokenbalance') {
            if (data.result === '0' || data.result === 0 || data.result === '0x0') {
              console.log(`BSC API: 代币余额为0（正常情况）`);
              return '0';
            }
            // 检查是否是弃用端点错误
            if (data.result && typeof data.result === 'string' && data.result.includes('deprecated V1 endpoint')) {
              console.error(`BSC API 返回弃用端点错误: ${data.result}`);
              throw new Error(`BSC API 调用失败: 使用了已弃用的 V1 端点，请检查 API Key 或升级到 V2 API`);
            }
            // 如果 result 存在且不是 "0"，可能是有效的余额值
            if (data.result && data.result !== '0' && data.result !== 0 && typeof data.result === 'string' && !data.result.includes('deprecated')) {
              console.log(`BSC API: status=0 但 result 有值，使用 result: ${data.result}`);
              return String(data.result);
            }
          }
          // 检查是否是 API Key 相关错误
          if (data.message && (data.message.includes('Invalid API Key') || data.message.includes('Max rate limit') || data.message.includes('rate limit'))) {
            throw new Error(`BSC API Key 错误或达到限流: ${data.message}`);
          }
          // 检查是否是弃用端点错误（在 message 中）
          if (data.message && data.message.includes('deprecated')) {
            throw new Error(`BSC API 调用失败: 使用了已弃用的 V1 端点，请检查 API Key 或升级到 V2 API`);
          }
          // 其他错误
          throw new Error(`BSC API调用失败: ${data.message || 'Unknown error'}`);
        }
        
        if (data.status === '1' && data.message === 'OK') {
          return data.result;
        }
        
        throw new Error(`BSC API返回未知状态: status=${data.status}, message=${data.message}`);
      } catch (error: any) {
        lastError = error;
        if (attempt < maxRetries) {
          const delay = attempt * 1000;
          console.warn(`BSC API调用失败 (尝试 ${attempt}/${maxRetries}): ${error.message}，${delay}ms 后重试...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    throw new Error(`BSC API调用失败（已重试 ${maxRetries} 次）: ${lastError?.message || 'Unknown error'}`);
  }
  
  const url = new URL(chain.apiUrl);
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.append(key, value);
  });
  url.searchParams.append('apikey', BSCSCAN_API_KEY);

  const apiUrl = url.toString();
  console.log(`调用 ${chain.name} API: ${params.module}.${params.action} (地址: ${params.address || 'N/A'})`);

  const maxRetries = 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get(apiUrl, {
        timeout: 60000,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        httpAgent: new http.Agent({ 
          keepAlive: true,
          timeout: 30000,
        }),
        httpsAgent: new https.Agent({ 
          keepAlive: true,
          timeout: 30000,
        }),
      });

      const data = response.data;
      console.log(`${chain.name} API响应: status=${data.status}, message=${data.message}`);
      
      if (data.status === '0') {
        // 检查是否是"没有找到交易"的情况
        if (data.message && data.message.includes('No transactions found')) {
          console.log(`${chain.name} API: 没有找到交易记录`);
          return [];
        }
        // 对于 tokenbalance 查询，如果余额为 0，可能返回 status=0 但 result="0"
        if (params.action === 'tokenbalance' && (data.result === '0' || data.result === 0)) {
          console.log(`${chain.name} API: 代币余额为0（正常情况）`);
          return '0';
        }
        // 其他错误
        throw new Error(`${chain.name} API调用失败: ${data.message || 'Unknown error'}`);
      }
      
      if (data.status === '1' && data.message === 'OK') {
        return data.result;
      }
      
      throw new Error(`${chain.name} API返回未知状态: status=${data.status}, message=${data.message}`);
    } catch (error: any) {
      lastError = error;
      if (attempt < maxRetries) {
        const delay = attempt * 1000;
        console.warn(`${chain.name} API调用失败 (尝试 ${attempt}/${maxRetries}): ${error.message}，${delay}ms 后重试...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw new Error(`${chain.name} API调用失败（已重试 ${maxRetries} 次）: ${lastError?.message || 'Unknown error'}`);
}

/**
 * 调用 BSCScan 官方 API（用于查询 BSC 链）- 保持向后兼容
 */
async function callBSCScanBSCAPI(params: Record<string, string>): Promise<any> {
  // 直接调用 BSC API，避免循环调用
  return callChainExplorerAPI('bsc', params);
}

/**
 * 直接调用RPC方法，避免provider的网络检测问题
 */
async function callRPC(url: string, method: string, params: any[]): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000); // 15秒超时

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: method,
        params: params,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data: any = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message || `RPC error: ${JSON.stringify(data.error)}`);
    }
    
    return data.result;
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('请求超时');
    }
    
    // 处理连接错误
    const errorCode = error.code || error.name || '';
    const errorMsg = error.message || String(error);
    
    if (errorCode === 'ECONNREFUSED' || errorMsg.includes('ECONNREFUSED')) {
      throw new Error(`连接被拒绝: ${url}`);
    } else if (errorCode === 'ENOTFOUND' || errorMsg.includes('ENOTFOUND')) {
      throw new Error(`域名解析失败: ${url}`);
    } else if (errorCode === 'ETIMEDOUT' || errorMsg.includes('timeout')) {
      throw new Error(`请求超时: ${url}`);
    } else if (error.name === 'AggregateError') {
      const subErrors = error.errors?.map((e: any) => e.message || String(e)).join('; ') || '';
      throw new Error(`聚合错误: ${subErrors || errorMsg}`);
    }
    
    throw error;
  }
}

/**
 * BEP-20 代币余额信息
 */
export interface TokenBalance {
  contractAddress: string;
  tokenSymbol: string;
  tokenName: string;
  tokenDecimal: string;
  balance: string;
  balanceFormatted: string;
  chain?: string;
  chainId?: number;
}

// USDT 合约地址（BSC 主网）
const USDT_CONTRACT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';

/**
 * 使用 HTTP RPC 查询代币余额（支持多链）
 */
async function getTokenBalanceByRPC(
  address: string,
  contractAddress: string,
  chainKey: string = 'bsc'
): Promise<TokenBalance | null> {
  const chain = EVM_CHAINS[chainKey as keyof typeof EVM_CHAINS] || EVM_CHAINS.bsc;
  const rpcUrls = chain.rpcUrls;
  
  // 尝试使用 HTTP RPC 端点查询（直接使用 RPC 调用，避免 JsonRpcProvider 的网络检测问题）
  for (const rpcUrl of rpcUrls) {
    try {
      console.log(`使用 ${chain.name} HTTP RPC 查询代币余额: ${address}, 合约: ${contractAddress}, RPC: ${rpcUrl}`);
      
      // 直接使用 RPC 调用，避免 JsonRpcProvider 的网络检测问题
      // 使用 callRPC 函数直接调用 eth_call 方法
      
      // ERC-20 标准函数选择器
      // balanceOf(address) = 0x70a08231
      // decimals() = 0x313ce567
      // symbol() = 0x95d89b41
      // name() = 0x06fdde03
      
      const addressParam = address.toLowerCase().replace('0x', '').padStart(64, '0');
      const balanceOfData = '0x70a08231' + addressParam;
      
      // 查询余额
      const balanceHex = await callRPC(rpcUrl, 'eth_call', [
        {
          to: contractAddress.toLowerCase(),
          data: balanceOfData,
        },
        'latest',
      ]);
      
      // 处理余额结果
      // ERC-20 balanceOf 返回值应该是32字节（64个十六进制字符）
      // 如果返回值过长，可能是格式错误，只取前64个字符
      let balanceHexNormalized = balanceHex;
      if (balanceHex && balanceHex.startsWith('0x')) {
        const hexPart = balanceHex.substring(2);
        // 如果 hex 部分超过64个字符，只取前64个字符
        if (hexPart.length > 64) {
          console.warn(`⚠️ RPC 返回的余额值格式异常（长度: ${hexPart.length}），只取前64个字符: ${balanceHex.substring(0, 66)}`);
          balanceHexNormalized = '0x' + hexPart.substring(0, 64);
        }
      }
      
      let balanceBigInt: bigint;
      if (!balanceHexNormalized || balanceHexNormalized === '0x' || balanceHexNormalized === '0x0') {
        balanceBigInt = BigInt(0);
      } else {
        try {
          balanceBigInt = BigInt(balanceHexNormalized);
        } catch (err) {
          console.warn(`无法解析余额: ${balanceHexNormalized}, 原始值: ${balanceHex}, 使用 0`);
          balanceBigInt = BigInt(0);
        }
      }
      
      // 检查是否是已知代币（特别是 vUSDT）
      const contractAddrLower = contractAddress.toLowerCase();
      const isVUSDTToken = contractAddrLower === '0xfd5840cd36d94d7229439859c0112a4185bc0255';
      const knownTokenInfo = BSC_KNOWN_TOKENS[contractAddrLower];
      
      // 记录查询结果
      if (balanceBigInt > 0n) {
        console.log(`RPC 查询余额成功: ${contractAddress} = ${balanceHex} (${balanceBigInt.toString()})`);
      } else {
        if (isVUSDTToken) {
          console.warn(`⚠️ vUSDT RPC 查询余额为 0: ${contractAddress}, 原始值: ${balanceHex}, 这可能不正确！`);
        } else {
          console.log(`RPC 查询余额为 0: ${contractAddress}`);
        }
      }
      
      // 查询 decimals（如果失败，默认18）
      // 对于已知代币（如 vUSDT），使用已知的 decimals
      let decimalsNum = 18;
      if (knownTokenInfo) {
        decimalsNum = parseInt(knownTokenInfo.decimals);
        console.log(`使用已知代币 ${knownTokenInfo.symbol} 的 decimals: ${decimalsNum}`);
      } else {
        try {
          const decimalsHex = await callRPC(rpcUrl, 'eth_call', [
            {
              to: contractAddress.toLowerCase(),
              data: '0x313ce567',
            },
            'latest',
          ]);
          if (decimalsHex && decimalsHex !== '0x') {
            decimalsNum = parseInt(decimalsHex, 16);
          }
        } catch (err) {
          // 如果查询 decimals 失败，使用默认值18
        }
      }
      
      // 查询 symbol（如果失败，使用默认值）
      // 注意：由于直接 RPC 调用解码字符串比较复杂，我们暂时使用默认值
      // 实际的 symbol 和 name 会从交易记录中获取
      let symbol = 'UNKNOWN';
      let name = 'Unknown Token';
      
      // 尝试查询 symbol（简化版本，如果失败就使用默认值）
      try {
        const symbolHex = await callRPC(rpcUrl, 'eth_call', [
          {
            to: contractAddress.toLowerCase(),
            data: '0x95d89b41',
          },
          'latest',
        ]);
        if (symbolHex && symbolHex !== '0x' && symbolHex.length > 66) {
          // 尝试解码字符串（简化版本）
          try {
            const decoded = ethers.AbiCoder.defaultAbiCoder().decode(['string'], symbolHex);
            if (decoded && decoded[0]) {
              symbol = decoded[0];
            }
          } catch (decodeErr) {
            // 解码失败，使用默认值
          }
        }
      } catch (err) {
        // 如果查询 symbol 失败，使用默认值
      }
      
      // 尝试查询 name（简化版本，如果失败就使用默认值）
      try {
        const nameHex = await callRPC(rpcUrl, 'eth_call', [
          {
            to: contractAddress.toLowerCase(),
            data: '0x06fdde03',
          },
          'latest',
        ]);
        if (nameHex && nameHex !== '0x' && nameHex.length > 66) {
          // 尝试解码字符串（简化版本）
          try {
            const decoded = ethers.AbiCoder.defaultAbiCoder().decode(['string'], nameHex);
            if (decoded && decoded[0]) {
              name = decoded[0];
            }
          } catch (decodeErr) {
            // 解码失败，使用默认值
          }
        }
      } catch (err) {
        // 如果查询 name 失败，使用默认值
      }
      
      // 对于已知代币，使用已知的信息和 decimals
      const finalSymbol = knownTokenInfo?.symbol || symbol;
      const finalName = knownTokenInfo?.name || name;
      const finalDecimals = knownTokenInfo ? parseInt(knownTokenInfo.decimals) : decimalsNum;
      
      // 使用正确的 decimals 计算余额
      const balanceFormatted = ethers.formatUnits(balanceBigInt, finalDecimals);
      
      // 即使余额为 0，也返回结果（让调用者决定是否包含）
      // 这样已知代币（如 vUSDT）即使余额为 0 也能被查询到
      if (balanceBigInt > 0n) {
        console.log(`${chain.name} HTTP RPC 查询成功: ${finalSymbol} 余额 = ${balanceFormatted} (来自 ${rpcUrl}, decimals: ${finalDecimals})`);
      } else {
        if (isVUSDTToken) {
          console.warn(`⚠️ ${chain.name} HTTP RPC 查询 vUSDT 余额为 0 (来自 ${rpcUrl})，这可能不正确！原始值: ${balanceHex}`);
        } else {
          console.log(`${chain.name} HTTP RPC 查询成功: ${finalSymbol} 余额 = 0 (来自 ${rpcUrl})`);
        }
      }
      
      return {
        contractAddress: contractAddress.toLowerCase(),
        tokenSymbol: finalSymbol,
        tokenName: finalName,
        tokenDecimal: finalDecimals.toString(),
        balance: balanceBigInt.toString(),
        balanceFormatted: balanceFormatted,
        chain: chain.name,
        chainId: chain.chainId,
      };
    } catch (error: any) {
      const errorCode = error.code || error.name || '';
      const errorMsg = error.message || String(error);
      
      // 检查是否是网络检测失败的错误
      if (errorMsg.includes('failed to detect network') || errorMsg.includes('cannot start up')) {
        console.warn(`HTTP RPC ${rpcUrl} 网络检测失败，跳过此节点: ${errorMsg}`);
        // 继续尝试下一个 RPC 端点
        continue;
      }
      
      // 详细记录不同类型的错误
      if (errorCode === 'ECONNREFUSED' || errorMsg.includes('ECONNREFUSED')) {
        console.warn(`HTTP RPC ${rpcUrl} 连接被拒绝: ${errorMsg}`);
      } else if (errorCode === 'ENOTFOUND' || errorMsg.includes('ENOTFOUND')) {
        console.warn(`HTTP RPC ${rpcUrl} 域名解析失败: ${errorMsg}`);
      } else if (errorCode === 'ETIMEDOUT' || errorMsg.includes('timeout') || errorMsg.includes('超时')) {
        console.warn(`HTTP RPC ${rpcUrl} 请求超时: ${errorMsg}`);
      } else if (error.name === 'AggregateError') {
        console.warn(`HTTP RPC ${rpcUrl} 聚合错误: ${errorMsg}`);
        if (error.errors && Array.isArray(error.errors)) {
          error.errors.forEach((err: any, index: number) => {
            console.warn(`  子错误 ${index + 1}: ${err.message || err}`);
          });
        }
      } else {
        console.warn(`HTTP RPC ${rpcUrl} 查询失败: ${errorMsg}`);
      }
      
      // 继续尝试下一个 RPC 端点
      continue;
    }
  }
  
  console.error(`所有 HTTP RPC 端点都失败，无法查询代币余额: ${contractAddress}`);
  return null;
}

/**
 * 使用BSCScan API获取单个BEP-20代币余额
 */
async function getTokenBalanceByAPI(
  address: string, 
  contractAddress: string,
  tokenInfo?: { symbol: string; name: string; decimals: string }
): Promise<TokenBalance | null> {
  try {
    // 使用 tokenbalance 接口查询特定代币余额
    // 注意：参数名必须是小写的 contractaddress
    const balanceResult = await callBSCScanAPI({
      module: 'account',
      action: 'tokenbalance',
      contractaddress: contractAddress.toLowerCase(), // 确保地址是小写
      address: address.toLowerCase(), // 确保地址是小写
      tag: 'latest',
    });
    
    // 检查返回结果
    if (balanceResult === null || balanceResult === undefined) {
      return null; // 余额为0或查询失败
    }
    
    // BSCScan返回的是代币最小单位（字符串），需要根据小数位转换
    let balance: bigint;
    try {
      const balanceStr = String(balanceResult);
      balance = BigInt(balanceStr);
    } catch (err: any) {
      console.warn(`无法解析余额结果: ${balanceResult}, 类型: ${typeof balanceResult}`);
      return null;
    }
    
    // 即使余额为0，也返回结果（不返回null），以便用户看到所有代币
    // 注意：如果余额为0，仍然返回，但前端可以选择是否显示
    
    // 使用传入的代币信息，如果没有则使用默认值
    // 注意：tokeninfo API 是 Pro 端点，免费 API 无法使用，所以从交易记录中提取信息
    const tokenSymbol = tokenInfo?.symbol || 'UNKNOWN';
    const tokenName = tokenInfo?.name || 'Unknown Token';
    const tokenDecimal = tokenInfo?.decimals || '18';
    
    const decimals = parseInt(tokenDecimal || '18');
    const balanceFormatted = ethers.formatUnits(balance, decimals);
    
    return {
      contractAddress: contractAddress.toLowerCase(),
      tokenSymbol: tokenSymbol,
      tokenName: tokenName,
      tokenDecimal: tokenDecimal,
      balance: balance.toString(),
      balanceFormatted: balanceFormatted,
    };
  } catch (error: any) {
    console.warn(`查询代币余额失败: ${contractAddress}, ${error.message}`);
    return null;
  }
}

/**
 * 使用BSCScan API获取所有代币余额（支持指定链）
 */
async function getAllTokenBalancesByAPI(address: string, chainid: string = '1'): Promise<TokenBalance[]> {
  try {
    const chainName = chainid === '1' ? '以太坊' : chainid === '56' ? 'BSC' : `链 ${chainid}`;
    console.log(`使用BSCScan API查询 ${chainName} 链上所有代币余额: ${address}`);
    
    // 第一步：使用 tokentx 接口获取所有代币交易记录，提取唯一的代币合约地址和代币信息
    const pageSize = 10000;
    let allTransactions: any[] = [];
    let page = 1;
    let hasMore = true;
    const uniqueTokenAddresses = new Set<string>();
    // 存储代币信息（从交易记录中提取）
    const tokenInfoMap = new Map<string, { symbol: string; name: string; decimals: string }>();
    
    // 分页获取所有代币交易
    while (hasMore) {
      const params: Record<string, string> = {
        module: 'account',
        action: 'tokentx',
        address: address.toLowerCase(),
        sort: 'desc',
        page: page.toString(),
        offset: pageSize.toString(),
      };
      
      console.log(`查询第 ${page} 页代币交易（每页 ${pageSize} 条）...`);
      const apiResult = await callBSCScanAPI(params);
      
      if (!apiResult || !Array.isArray(apiResult) || apiResult.length === 0) {
        hasMore = false;
        break;
      }
      
      allTransactions = allTransactions.concat(apiResult);
      
      // 提取所有唯一的代币合约地址和代币信息
      for (const tx of apiResult) {
        if (tx.contractAddress) {
          const contractAddr = tx.contractAddress.toLowerCase();
          uniqueTokenAddresses.add(contractAddr);
          
          // 从交易记录中提取代币信息（如果还没有存储）
          if (!tokenInfoMap.has(contractAddr)) {
            tokenInfoMap.set(contractAddr, {
              symbol: tx.tokenSymbol || 'UNKNOWN',
              name: tx.tokenName || 'Unknown Token',
              decimals: tx.tokenDecimal || '18',
            });
          }
        }
      }
      
      console.log(`第 ${page} 页返回 ${apiResult.length} 条记录，累计找到 ${uniqueTokenAddresses.size} 种代币`);
      
      // 如果返回的记录数少于pageSize，说明已经是最后一页
      if (apiResult.length < pageSize) {
        hasMore = false;
      } else {
        page++;
        // 添加短暂延迟，避免API限流
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }
    
    console.log(`共找到 ${uniqueTokenAddresses.size} 种不同的代币，开始查询余额...`);
    
    // 第二步：对每个代币合约地址查询余额
    const tokenBalances: TokenBalance[] = [];
    const tokenAddressesArray = Array.from(uniqueTokenAddresses);
    
    // 并发查询，但限制并发数量以避免API限流
    const concurrency = 5; // 每次最多5个并发请求
    for (let i = 0; i < tokenAddressesArray.length; i += concurrency) {
      const batch = tokenAddressesArray.slice(i, i + concurrency);
      const promises = batch.map(contractAddress => {
        const tokenInfo = tokenInfoMap.get(contractAddress);
        return getTokenBalanceByAPI(address, contractAddress, tokenInfo);
      });
      const results = await Promise.all(promises);
      
      for (const result of results) {
        if (result !== null) {
          tokenBalances.push(result);
        }
      }
      
      // 批次之间添加延迟
      if (i + concurrency < tokenAddressesArray.length) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
    
    // 按余额从大到小排序
    tokenBalances.sort((a, b) => {
      const balanceA = parseFloat(a.balanceFormatted);
      const balanceB = parseFloat(b.balanceFormatted);
      return balanceB - balanceA;
    });
    
    console.log(`查询完成: 共找到 ${tokenBalances.length} 种代币（包括余额为0的代币）`);
    return tokenBalances;
  } catch (error: any) {
    console.error(`BSCScan API查询所有BEP-20代币余额失败: ${error.message}`);
    if (error.stack) {
      console.error(`错误堆栈: ${error.stack.substring(0, 500)}`);
    }
    throw error;
  }
}

/**
 * 使用直接RPC调用获取余额（备选方案）
 */
async function getBalanceDirect(address: string): Promise<string> {
  const errors: string[] = [];
  
  for (let i = 0; i < BSC_RPC_URLS.length; i++) {
    const url = BSC_RPC_URLS[i];
    try {
      console.log(`尝试使用RPC ${i + 1}/${BSC_RPC_URLS.length}: ${url}`);
      const balanceHex = await callRPC(url, 'eth_getBalance', [address, 'latest']);
      const balance = BigInt(balanceHex);
      const balanceBNB = ethers.formatEther(balance);
      console.log(`成功获取余额: ${balanceBNB} BNB (来自 ${url})`);
      return balanceBNB;
    } catch (error: any) {
      const errorMsg = error.message || '未知错误';
      errors.push(`${url}: ${errorMsg}`);
      console.warn(`RPC ${i + 1} (${url}) 失败:`, errorMsg);
      // 继续尝试下一个节点
      continue;
    }
  }
  
  console.error('所有RPC节点都失败:', errors);
  throw new Error(`所有RPC节点都不可用。错误详情: ${errors.slice(0, 3).join('; ')}`);
}

// 延迟创建provider（只在需要时创建，用于复杂查询）
let providerInstance: ethers.JsonRpcProvider | null = null;

// 当前使用的RPC URL索引（用于复杂查询时的provider）
let currentProviderIndex = 0;

/**
 * 获取provider（延迟创建，避免启动时检测网络）
 */
function getProvider(): ethers.JsonRpcProvider {
  if (!providerInstance) {
    // 只在第一次使用时创建，使用当前索引的URL
    // 使用 Network 对象明确指定网络，避免自动检测
    try {
      const network = new ethers.Network('BSC', 56);
      const newProvider = new ethers.JsonRpcProvider(
        BSC_RPC_URLS[currentProviderIndex],
        network
      );
      
      providerInstance = newProvider;
      
      // 在后台尝试获取网络信息，如果失败则忽略（Provider 仍然可以使用）
      // 使用 setTimeout 延迟执行，避免阻塞主流程
      setTimeout(() => {
        newProvider.getNetwork().catch(() => {
          // 忽略网络检测错误，Provider 仍然可以使用
          console.warn('Provider 网络检测失败，但 Provider 仍然可用');
        });
      }, 0);
    } catch (error: any) {
      const errorMsg = error.message || String(error);
      if (errorMsg.includes('failed to detect network') || errorMsg.includes('cannot start up')) {
        console.warn(`Provider 网络检测失败: ${errorMsg}`);
        // 即使网络检测失败，也尝试继续使用 Provider
        // 创建一个新的 Provider 实例
        const network = new ethers.Network('BSC', 56);
        providerInstance = new ethers.JsonRpcProvider(
          BSC_RPC_URLS[currentProviderIndex],
          network
        );
      } else {
        console.error(`创建 Provider 失败: ${errorMsg}`);
        throw error;
      }
    }
  }
  
  if (!providerInstance) {
    throw new Error('无法创建 Provider 实例');
  }
  
  return providerInstance;
}

/**
 * 获取当前provider（用于复杂查询）
 */
function getCurrentProvider(): ethers.JsonRpcProvider {
  return getProvider();
}

/**
 * 切换到下一个RPC节点
 */
function switchToNextProvider(): void {
  currentProviderIndex = (currentProviderIndex + 1) % BSC_RPC_URLS.length;
  // 重置provider实例，下次使用时创建新的
  providerInstance = null;
  console.log(`切换到RPC节点 ${currentProviderIndex + 1}: ${BSC_RPC_URLS[currentProviderIndex]}`);
}

/**
 * 使用直接RPC调用获取区块号
 */
async function getBlockNumberDirect(): Promise<number> {
  for (const url of BSC_RPC_URLS) {
    try {
      const blockNumberHex = await callRPC(url, 'eth_blockNumber', []);
      return parseInt(blockNumberHex, 16);
    } catch (error: any) {
      console.warn(`RPC ${url} 获取区块号失败:`, error.message);
      continue;
    }
  }
  throw new Error('所有RPC节点都不可用');
}

/**
 * 根据日期查找对应的区块号（近似值）
 * BSC大约每3秒出一个区块，一天大约28800个区块
 */
async function findBlockByDate(targetDate: string, isStart: boolean = true): Promise<number> {
  const targetTimestamp = Math.floor(new Date(targetDate).getTime() / 1000);
  const currentBlock = await getBlockNumberDirect();
  
  // 获取当前区块的时间戳
  let currentBlockData: any = null;
  for (const url of BSC_RPC_URLS) {
    try {
      const blockHex = '0x' + currentBlock.toString(16);
      currentBlockData = await callRPC(url, 'eth_getBlockByNumber', [blockHex, false]);
      if (currentBlockData) break;
    } catch (err) {
      continue;
    }
  }
  
  if (!currentBlockData) {
    throw new Error('无法获取当前区块信息');
  }
  
  const currentTimestamp = parseInt(currentBlockData.timestamp || '0x0', 16);
  const blockTime = 3; // BSC大约每3秒一个区块
  const timeDiff = targetTimestamp - currentTimestamp;
  const blockDiff = Math.floor(timeDiff / blockTime);
  
  let estimatedBlock = currentBlock + blockDiff;
  
  // 二分查找精确的区块号
  let low = Math.max(0, estimatedBlock - 10000);
  let high = currentBlock;
  let result = estimatedBlock;
  
  for (let i = 0; i < 20; i++) { // 最多20次迭代
    const mid = Math.floor((low + high) / 2);
    let midBlockData: any = null;
    
    for (const url of BSC_RPC_URLS) {
      try {
        const blockHex = '0x' + mid.toString(16);
        midBlockData = await callRPC(url, 'eth_getBlockByNumber', [blockHex, false]);
        if (midBlockData) break;
      } catch (err) {
        continue;
      }
    }
    
    if (!midBlockData) {
      break;
    }
    
    const midTimestamp = parseInt(midBlockData.timestamp || '0x0', 16);
    
    if (isStart) {
      if (midTimestamp >= targetTimestamp) {
        result = mid;
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    } else {
      if (midTimestamp <= targetTimestamp) {
        result = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    
    if (low > high) break;
  }
  
  return Math.max(0, result);
}

/**
 * 带重试的RPC调用，自动切换provider（用于复杂查询）
 */
async function callWithRetry<T>(
  fn: (provider: ethers.JsonRpcProvider) => Promise<T>,
  maxRetries: number = 3
): Promise<T> {
  let lastError: Error | null = null;
  const maxProviderAttempts = BSC_RPC_URLS.length;
  
  for (let attempt = 0; attempt < maxRetries * maxProviderAttempts; attempt++) {
    try {
      const provider = getCurrentProvider();
      const result = await Promise.race([
        fn(provider),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('请求超时')), 20000)
        )
      ]);
      return result;
    } catch (error: any) {
      lastError = error;
      const providerIndex = currentProviderIndex + 1;
      console.warn(`Provider ${providerIndex} (${BSC_RPC_URLS[currentProviderIndex]}) 失败: ${error.message}`);
      
      // 切换到下一个provider
      switchToNextProvider();
      
      // 如果已经尝试了所有provider，等待一下再重试
      if ((attempt + 1) % maxProviderAttempts === 0) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }
  
  throw lastError || new Error('所有RPC节点都不可用，请稍后重试');
}

export interface Transaction {
  hash: string;
  from: string;
  to: string;
  value: string;
  valueBNB: string;
  timestamp: number;
  date: string;
  blockNumber: number;
  fee: string; // 交易费用（Wei）
  feeBNB: string; // 交易费用（BNB）
  // BEP-20 代币相关字段
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
  contractAddress?: string;
  valueFormatted?: string; // 格式化后的代币数量
}

export interface TransactionStats {
  transactions: Transaction[];
  totalCount: number;
  totalAmount: string;
  totalAmountBNB: string;
  totalFee: string; // 总交易费用（Wei）
  totalFeeBNB: string; // 总交易费用（BNB）
  byDate: { 
    [date: string]: { 
      count: number; 
      amount: string; 
      amountBNB: string;
      fee: string;
      feeBNB: string;
    } 
  };
}

/**
 * 使用BSCScan API获取BEP-20代币交易记录（快速，支持分页）
 */
async function getTransactionsByAPI(
  fromAddress: string,
  toAddress: string,
  startBlock?: number,
  endBlock?: number,
  contractAddress?: string
): Promise<TransactionStats> {
  try {
    const contractAddr = contractAddress ? contractAddress.toLowerCase() : undefined;
    console.log(`使用BSCScan API查询BEP-20代币交易: ${fromAddress} -> ${toAddress}${contractAddr ? ` (代币合约地址: ${contractAddr})` : ''}`);
    
    // BSCScan API 分页参数：每页最多10000条记录
    const pageSize = 10000;
    let allTransactions: any[] = [];
    let page = 1;
    let hasMore = true;
    
    // 分页获取所有代币交易
    while (hasMore) {
      const params: Record<string, string> = {
        module: 'account',
        action: 'tokentx',
        address: fromAddress.toLowerCase(),
        sort: 'asc',
        page: page.toString(),
        offset: pageSize.toString(),
      };
      
      // 如果指定了代币合约地址（如 vUSDT），添加到查询参数中用于过滤
      if (contractAddr) {
        params.contractaddress = contractAddr; // 代币合约地址，用于过滤特定代币的交易
      }
      
      if (startBlock !== undefined) {
        params.startblock = startBlock.toString();
      }
      if (endBlock !== undefined) {
        params.endblock = endBlock.toString();
      }
      
      console.log(`查询第 ${page} 页代币交易（每页 ${pageSize} 条）...`);
      // 对于BSC链，使用BSCScan的BSC API，而不是以太坊API
      const apiResult = await callChainExplorerAPI('bsc', params);
      
      if (!apiResult || !Array.isArray(apiResult) || apiResult.length === 0) {
        // 没有更多数据了
        hasMore = false;
        break;
      }
      
      allTransactions = allTransactions.concat(apiResult);
      console.log(`第 ${page} 页返回 ${apiResult.length} 条记录，累计 ${allTransactions.length} 条`);
      
      // 如果返回的记录数少于pageSize，说明已经是最后一页
      if (apiResult.length < pageSize) {
        hasMore = false;
      } else {
        page++;
        // 添加短暂延迟，避免API限流
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }
    
    const apiResult = allTransactions;
    
    // 处理API返回结果
    if (!apiResult || apiResult.length === 0) {
      // 如果没有结果，返回空统计
      console.log('BSCScan API返回空结果');
      return {
        transactions: [],
        totalCount: 0,
        totalAmount: '0',
        totalAmountBNB: '0',
        totalFee: '0',
        totalFeeBNB: '0',
        byDate: {},
      };
    }
    
    if (!Array.isArray(apiResult)) {
      // 如果result不是数组，可能是错误信息字符串
      if (typeof apiResult === 'string') {
        console.error(`BSCScan API返回非数组结果: ${apiResult}`);
        throw new Error(`BSCScan API返回错误: ${apiResult}`);
      }
      console.error(`BSCScan API返回无效类型: ${typeof apiResult}`);
      throw new Error(`Invalid API response: ${typeof apiResult}`);
    }
    
    console.log(`BSCScan API返回 ${apiResult.length} 条代币交易记录（过滤前）`);
    
    const fromAddr = fromAddress.toLowerCase();
    const toAddr = toAddress.toLowerCase();
    const transactions: Transaction[] = [];
    
    // 统计信息
    let skippedNoFrom = 0;
    let skippedNoTo = 0;
    let skippedAddressMismatch = 0;
    let skippedNoFee = 0;
    
    // 第一步：收集所有匹配的代币交易
    const matchedTokenTxs: any[] = [];
    let skippedContractMismatch = 0;
    
    for (const tx of apiResult) {
      // 检查基本字段
      if (!tx.from) {
        skippedNoFrom++;
        continue;
      }
      if (!tx.to) {
        skippedNoTo++;
        continue;
      }
      
      // 如果指定了代币合约地址，检查交易中的代币合约地址是否匹配
      if (contractAddr && tx.contractAddress?.toLowerCase() !== contractAddr) {
        skippedContractMismatch++;
        continue;
      }
      
      // 检查地址匹配（代币交易的from和to字段）
      if (tx.from.toLowerCase() !== fromAddr || tx.to.toLowerCase() !== toAddr) {
        skippedAddressMismatch++;
        continue;
      }
      
      matchedTokenTxs.push(tx);
    }
    
    console.log(`找到 ${matchedTokenTxs.length} 笔匹配的代币交易`);
    
    // 第二步：查询对应的普通交易以获取 gas 费用信息
    // 通过查询 fromAddress 的所有普通交易，然后通过交易哈希匹配
    const gasFeeMap = new Map<string, { gasUsed: bigint; gasPrice: bigint; fee: bigint }>();
    
    if (matchedTokenTxs.length > 0) {
      // 收集所有需要查询的交易哈希
      const txHashes = new Set(matchedTokenTxs.map(tx => tx.hash).filter(Boolean));
      console.log(`需要查询 ${txHashes.size} 个交易哈希的 gas 费用信息`);
      
      // 查询 fromAddress 的普通交易（txlist），通过交易哈希匹配获取 gas 信息
      try {
        const txListParams: Record<string, string> = {
          module: 'account',
          action: 'txlist',
          address: fromAddress.toLowerCase(),
          sort: 'asc',
          page: '1',
          offset: '10000', // 查询最多10000条，应该足够匹配
        };
        
        if (startBlock !== undefined) {
          txListParams.startblock = startBlock.toString();
        }
        if (endBlock !== undefined) {
          txListParams.endblock = endBlock.toString();
        }
        
        console.log('查询普通交易以获取 gas 费用信息...');
        // 对于BSC链，使用BSCScan的BSC API
        const txListResult = await callChainExplorerAPI('bsc', txListParams);
        
        if (txListResult && Array.isArray(txListResult)) {
          // 遍历普通交易，找到匹配的交易哈希
          for (const normalTx of txListResult) {
            if (normalTx.hash && txHashes.has(normalTx.hash)) {
              const gasUsed = BigInt(normalTx.gasUsed || '0');
              const gasPrice = BigInt(normalTx.gasPrice || '0');
              const fee = gasUsed * gasPrice;
              
              if (fee > 0n) {
                gasFeeMap.set(normalTx.hash, { gasUsed, gasPrice, fee });
              }
            }
          }
          console.log(`从普通交易中获取到 ${gasFeeMap.size} 个交易的 gas 费用信息`);
        }
      } catch (err: any) {
        console.warn(`查询普通交易失败，将使用代币交易中的 gas 信息（如果有）: ${err.message}`);
      }
    }
    
    // 第三步：处理匹配的代币交易
    for (const tx of matchedTokenTxs) {
      // 尝试从 gasFeeMap 中获取 gas 费用信息
      let gasUsed = BigInt(0);
      let gasPrice = BigInt(0);
      
      const gasInfo = gasFeeMap.get(tx.hash);
      if (gasInfo) {
        gasUsed = gasInfo.gasUsed;
        gasPrice = gasInfo.gasPrice;
      } else {
        // 如果 gasFeeMap 中没有，尝试从代币交易数据中获取（某些 API 可能包含）
        gasUsed = BigInt(tx.gasUsed || tx.gas || '0');
        gasPrice = BigInt(tx.gasPrice || tx.gasPriceWei || '0');
      }
      
      const fee = gasUsed * gasPrice;
      
      // 即使费用为0，也记录这笔交易（因为可能是代币转账，费用信息缺失）
      if (fee === 0n) {
        skippedNoFee++;
        // 仍然记录交易，但费用为0
      }
      
      // 所有条件都满足，添加交易（包括0值交易和失败的交易，只要产生了费用）
      const timestamp = parseInt(tx.timeStamp);
      const date = new Date(timestamp * 1000).toISOString().split('T')[0];
      
      // 代币交易中的value是代币数量（最小单位），需要根据小数位转换
      const tokenValue = BigInt(tx.value || '0');
      const tokenDecimal = parseInt(tx.tokenDecimal || '18');
      const valueFormatted = ethers.formatUnits(tokenValue, tokenDecimal);
      
      // 对于统计，我们仍然使用原始value（最小单位）
      // valueBNB字段在这里表示代币数量（格式化后的）
      const feeBNB = ethers.formatEther(fee);

      transactions.push({
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        value: tokenValue.toString(),
        valueBNB: valueFormatted, // 这里存储格式化后的代币数量
        timestamp: timestamp,
        date: date,
        blockNumber: parseInt(tx.blockNumber),
        fee: fee.toString(),
        feeBNB: feeBNB,
        // BEP-20 代币信息
        tokenSymbol: tx.tokenSymbol || 'UNKNOWN',
        tokenName: tx.tokenName || 'Unknown Token',
        tokenDecimal: tx.tokenDecimal || '18',
        contractAddress: tx.contractAddress?.toLowerCase(),
        valueFormatted: valueFormatted,
      });
    }
    
    const totalPages = allTransactions.length > 0 ? (allTransactions.length <= pageSize ? 1 : page - 1) : 0;
    console.log(`BSCScan API查询完成，共查询 ${totalPages} 页，API返回 ${apiResult.length} 条记录，过滤后找到 ${transactions.length} 笔匹配交易（from: ${fromAddress}, to: ${toAddress}${contractAddr ? `, 合约: ${contractAddr}` : ''}）`);
    console.log(`过滤统计: 无from字段=${skippedNoFrom}, 无to字段=${skippedNoTo}, 地址不匹配=${skippedAddressMismatch}, 合约不匹配=${skippedContractMismatch}, 无费用交易=${skippedNoFee}`);
    
    // 如果指定了合约地址但没有找到交易，输出调试信息
    if (contractAddr && transactions.length === 0 && apiResult.length > 0) {
      console.warn(`⚠️ 警告：指定了合约地址 ${contractAddr}，但未找到匹配的交易`);
      console.warn(`API返回了 ${apiResult.length} 条记录，但都被过滤掉了`);
      console.warn(`过滤详情: 地址不匹配=${skippedAddressMismatch}, 合约不匹配=${skippedContractMismatch}`);
      // 输出前几条交易的示例，用于调试
      if (apiResult.length > 0) {
        const sampleTx = apiResult[0];
        console.warn(`示例交易: from=${sampleTx.from}, to=${sampleTx.to}, contractAddress=${sampleTx.contractAddress}`);
        console.warn(`期望: from=${fromAddr}, to=${toAddr}, contractAddress=${contractAddr}`);
      }
    } else if (contractAddr && apiResult.length === 0) {
      console.warn(`⚠️ 警告：指定了合约地址 ${contractAddr}，但API没有返回任何交易记录`);
      console.warn(`这可能意味着：1) 该地址确实没有该代币的交易；2) API查询参数有问题；3) 需要检查地址格式`);
    }
    
    // 按日期统计
    const byDate: { [date: string]: { count: number; amount: string; amountBNB: string; fee: string; feeBNB: string } } = {};
    let totalAmount = BigInt(0);
    let totalFee = BigInt(0);

    console.log(`开始统计: 共 ${transactions.length} 笔交易`);
    transactions.forEach((tx) => {
      if (!byDate[tx.date]) {
        byDate[tx.date] = { count: 0, amount: '0', amountBNB: '0', fee: '0', feeBNB: '0' };
      }
      byDate[tx.date].count++;
      // 对于代币交易，amount存储原始代币数量（最小单位），amountBNB存储格式化后的代币数量
      byDate[tx.date].amount = (BigInt(byDate[tx.date].amount) + BigInt(tx.value)).toString();
      // 累加格式化后的代币数量（作为字符串相加，然后转换）
      const currentAmountBNB = parseFloat(byDate[tx.date].amountBNB || '0');
      const txAmountBNB = parseFloat(tx.valueBNB || '0');
      byDate[tx.date].amountBNB = (currentAmountBNB + txAmountBNB).toFixed(8);
      byDate[tx.date].fee = (BigInt(byDate[tx.date].fee) + BigInt(tx.fee)).toString();
      byDate[tx.date].feeBNB = (
        parseFloat(byDate[tx.date].feeBNB) + parseFloat(tx.feeBNB)
      ).toFixed(8);
      totalAmount += BigInt(tx.value);
      totalFee += BigInt(tx.fee);
    });
    
    // 验证统计结果
    // 对于代币交易，totalAmountBNB表示总代币数量（格式化后的）
    const totalAmountFormatted = transactions.reduce((sum, tx) => {
      return sum + parseFloat(tx.valueBNB || '0');
    }, 0);
    
    console.log(`统计完成: 交易次数=${transactions.length}, 总代币数量=${totalAmountFormatted.toFixed(8)}, 总费用=${ethers.formatEther(totalFee)} BNB`);

    return {
      transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
      totalCount: transactions.length,
      totalAmount: totalAmount.toString(),
      totalAmountBNB: totalAmountFormatted.toFixed(8), // 格式化后的总代币数量
      totalFee: totalFee.toString(),
      totalFeeBNB: ethers.formatEther(totalFee),
      byDate,
    };
  } catch (error: any) {
    console.error('BSCScan API查询失败:', error);
    throw error;
  }
}

/**
 * 使用RPC查询交易记录（备选方案）
 */
async function getTransactionsByRPC(
  fromAddress: string,
  toAddress: string,
  startBlock?: number,
  endBlock?: number
): Promise<TransactionStats> {
  try {
    // 如果没有指定区块范围，获取最近的区块
    if (!endBlock) {
      endBlock = await getBlockNumberDirect();
    }
    
    // 如果没有指定起始区块，默认查询最近6小时的数据（约7200个区块）
    if (!startBlock) {
      startBlock = Math.max(0, endBlock - 7200);
    }
    
    // 限制最大查询范围，避免查询时间过长（最多1天，约28800个区块）
    const maxBlockRange = 28800;
    if (endBlock - startBlock > maxBlockRange) {
      console.warn(`查询范围过大 (${endBlock - startBlock} 个区块)，限制为 ${maxBlockRange} 个区块`);
      startBlock = endBlock - maxBlockRange;
    }

    const transactions: Transaction[] = [];
    const fromAddr = fromAddress.toLowerCase();
    const toAddr = toAddress.toLowerCase();

    // 使用优化的方法：通过遍历区块查找交易
    // 为了平衡性能和准确性，我们使用合理的批次大小
    // 对于大量区块，使用更大的批次以减少循环开销
    const batchSize = 1000; // 增加批次大小，减少循环次数
    const totalBlocks = endBlock - startBlock;
    const numBatches = Math.ceil(totalBlocks / batchSize);
    
    // 如果区块数量很多，使用采样策略
    const shouldSample = totalBlocks > 5000;
    const sampleRate = shouldSample ? Math.ceil(totalBlocks / 5000) : 1; // 最多检查5000个区块

    console.log(`查询范围: 区块 ${startBlock} 到 ${endBlock} (共 ${totalBlocks} 个区块)`);
    if (shouldSample) {
      console.log(`使用采样策略，实际检查约 ${Math.ceil(totalBlocks / sampleRate)} 个区块`);
    }
    
    // 添加查询超时保护（最多2分钟）
    const queryStartTime = Date.now();
    const maxQueryTime = 2 * 60 * 1000; // 2分钟超时

    // 分批处理区块
    let queryTimeout = false;
    for (let batch = 0; batch < numBatches; batch++) {
      // 检查是否超时
      if (Date.now() - queryStartTime > maxQueryTime) {
        console.warn('查询超时，返回已找到的交易');
        queryTimeout = true;
        break;
      }
      
      const batchStart = startBlock + batch * batchSize;
      const batchEnd = Math.min(batchStart + batchSize - 1, endBlock);

      try {
        // 遍历批次中的每个区块
        // 如果使用采样，只检查部分区块
        for (let blockNum = batchStart; blockNum <= batchEnd; blockNum += sampleRate) {
          // 检查是否超时
          if (Date.now() - queryStartTime > maxQueryTime) {
            console.warn('查询超时，返回已找到的交易');
            queryTimeout = true;
            break;
          }
          
          if (queryTimeout) break;
          try {
            // 使用直接RPC调用获取区块，使用true参数获取完整交易对象
            // 这样可以避免为每笔交易单独调用RPC
            const blockHex = '0x' + blockNum.toString(16);
            let block: any = null;
            
            // 尝试使用直接RPC调用
            for (const url of BSC_RPC_URLS) {
              try {
                const blockData = await callRPC(url, 'eth_getBlockByNumber', [blockHex, true]);
                if (blockData) {
                  block = blockData;
                  break;
                }
              } catch (err) {
                continue; // 尝试下一个RPC节点
              }
            }
            
            if (!block || !block.transactions || block.transactions.length === 0) {
              continue; // 无法获取区块或没有交易，跳过
            }
            
            // 关键优化：当使用 eth_getBlockByNumber(blockNumber, true) 时
            // transactions 数组应该包含完整的交易对象
            // 但某些RPC可能只返回哈希，需要检查
            
            let blockTransactions: any[] = [];
            const firstTx = block.transactions[0];
            
            if (typeof firstTx === 'string') {
              // 如果是哈希数组，只检查前10个交易（大幅减少RPC调用）
              // 对于交易量大的区块，只检查少量交易以提高速度
              const txHashes = (block.transactions as string[]).slice(0, 10);
              
              // 快速获取这些交易的详情
              for (const txHash of txHashes) {
                try {
                  let tx: any = null;
                  for (const url of BSC_RPC_URLS) {
                    try {
                      tx = await callRPC(url, 'eth_getTransactionByHash', [txHash]);
                      if (tx) break;
                    } catch (err) {
                      continue;
                    }
                  }
                  if (tx) blockTransactions.push(tx);
                } catch (err) {
                  continue;
                }
              }
            } else if (firstTx && typeof firstTx === 'object') {
              // 如果是对象数组，直接使用（快速）
              blockTransactions = block.transactions;
            } else {
              continue;
            }
            
            // 如果交易数量过多，只检查前30个（大幅提高速度）
            if (blockTransactions.length > 30) {
              blockTransactions = blockTransactions.slice(0, 30);
            }
            
            // 检查区块中的所有交易
            for (const tx of blockTransactions) {
              try {
                // 快速过滤：先检查from和to地址，再检查value
                if (!tx.from || !tx.to) {
                  continue; // 跳过无效交易
                }
                
                // 检查地址是否匹配
                if (tx.from.toLowerCase() !== fromAddr || tx.to.toLowerCase() !== toAddr) {
                  continue; // 地址不匹配，跳过
                }
                
                // 地址匹配，获取receipt确认（包括0值交易和失败的交易，只要产生了费用就统计）
                const txHash = tx.hash;
                if (!txHash) continue;
                
                // 对于匹配的交易，获取receipt确认
                let receipt: any = null;
                for (const url of BSC_RPC_URLS) {
                  try {
                    receipt = await callRPC(url, 'eth_getTransactionReceipt', [txHash]);
                    if (receipt) break;
                  } catch (err) {
                    continue;
                  }
                }
                
                // 只要有receipt（说明交易已上链），就检查是否有费用产生
                if (receipt) {
                  const timestamp = parseInt(block.timestamp || '0x0', 16);
                  const date = new Date(timestamp * 1000).toISOString().split('T')[0];
                  const value = BigInt(tx.value || '0x0');
                  const valueBNB = ethers.formatEther(value);
                  
                  // 计算交易费用：gasUsed * gasPrice（即使交易失败，只要产生了费用就统计）
                  const gasUsed = BigInt(receipt.gasUsed || '0x0');
                  const gasPrice = BigInt(tx.gasPrice || receipt.effectiveGasPrice || '0x0');
                  const fee = gasUsed * gasPrice;
                  
                  // 只要产生了费用，就统计这笔交易（包括金额为0和失败的交易）
                  if (fee > 0n) {
                    const feeBNB = ethers.formatEther(fee);

                    transactions.push({
                      hash: txHash,
                      from: tx.from,
                      to: tx.to,
                      value: value.toString(),
                      valueBNB: valueBNB,
                      timestamp: timestamp,
                      date: date,
                      blockNumber: blockNum,
                      fee: fee.toString(),
                      feeBNB: feeBNB,
                    });
                  }
                }
              } catch (err) {
                // 忽略单个交易错误，继续处理
                continue;
              }
            }
          } catch (err) {
            // 忽略单个区块错误，继续处理
            continue;
          }
          
          if (queryTimeout) break;
        }
        
        if (queryTimeout) break;
        
        // 每处理完一批，输出进度
        if ((batch + 1) % 5 === 0) {
          const elapsed = Math.floor((Date.now() - queryStartTime) / 1000);
          console.log(`已处理 ${batch + 1}/${numBatches} 批次 (${Math.floor((batch + 1) / numBatches * 100)}%)，找到 ${transactions.length} 笔交易，耗时 ${elapsed} 秒`);
        }
      } catch (err) {
        console.error(`Error processing batch ${batch}:`, err);
        continue;
      }
    }
    
    const queryTime = Math.floor((Date.now() - queryStartTime) / 1000);
    if (queryTimeout) {
      console.log(`查询超时，已处理部分数据，共找到 ${transactions.length} 笔交易，耗时 ${queryTime} 秒`);
    } else {
      console.log(`查询完成，共找到 ${transactions.length} 笔交易，耗时 ${queryTime} 秒`);
    }

    // 按日期统计
    const byDate: { [date: string]: { count: number; amount: string; amountBNB: string; fee: string; feeBNB: string } } = {};
    let totalAmount = BigInt(0);
    let totalFee = BigInt(0);

    console.log(`RPC查询开始统计: 共 ${transactions.length} 笔交易`);
    transactions.forEach((tx) => {
      if (!byDate[tx.date]) {
        byDate[tx.date] = { count: 0, amount: '0', amountBNB: '0', fee: '0', feeBNB: '0' };
      }
      byDate[tx.date].count++;
      byDate[tx.date].amount = (BigInt(byDate[tx.date].amount) + BigInt(tx.value)).toString();
      byDate[tx.date].amountBNB = (
        parseFloat(byDate[tx.date].amountBNB) + parseFloat(tx.valueBNB)
      ).toFixed(8);
      byDate[tx.date].fee = (BigInt(byDate[tx.date].fee) + BigInt(tx.fee)).toString();
      byDate[tx.date].feeBNB = (
        parseFloat(byDate[tx.date].feeBNB) + parseFloat(tx.feeBNB)
      ).toFixed(8);
      totalAmount += BigInt(tx.value);
      totalFee += BigInt(tx.fee);
    });

    console.log(`RPC查询统计完成: 交易次数=${transactions.length}, 总金额=${ethers.formatEther(totalAmount)} BNB, 总费用=${ethers.formatEther(totalFee)} BNB`);

    return {
      transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
      totalCount: transactions.length,
      totalAmount: totalAmount.toString(),
      totalAmountBNB: ethers.formatEther(totalAmount),
      totalFee: totalFee.toString(),
      totalFeeBNB: ethers.formatEther(totalFee),
      byDate,
    };
  } catch (error: any) {
    console.error('Error in getTransactionsByRPC:', error);
    throw error;
  }
}

/**
 * 使用 Moralis API 查询 BSC 链上代币交易记录
 */
async function getTransactionsByMoralis(
  fromAddress: string,
  toAddress: string,
  startBlock?: number,
  endBlock?: number,
  contractAddress?: string
): Promise<TransactionStats> {
  try {
    await ensureMoralisInitialized();
    console.log(`使用 Moralis API 查询 BSC 链上代币交易: ${fromAddress} -> ${toAddress}${contractAddress ? ` (代币合约地址: ${contractAddress})` : ''}`);
    
    // 验证和规范化地址格式
    if (!fromAddress || typeof fromAddress !== 'string') {
      throw new Error(`无效的 fromAddress: ${fromAddress}`);
    }
    if (!toAddress || typeof toAddress !== 'string') {
      throw new Error(`无效的 toAddress: ${toAddress}`);
    }
    
    // 移除可能的空格并转换为小写
    const cleanedFromAddress = fromAddress.trim().toLowerCase();
    const cleanedToAddress = toAddress.trim().toLowerCase();
    
    // 确保地址有 0x 前缀
    const normalizedFromAddress = cleanedFromAddress.startsWith('0x') ? cleanedFromAddress : `0x${cleanedFromAddress}`;
    const normalizedToAddress = cleanedToAddress.startsWith('0x') ? cleanedToAddress : `0x${cleanedToAddress}`;
    const normalizedContractAddress = contractAddress ? (contractAddress.trim().toLowerCase().startsWith('0x') ? contractAddress.trim().toLowerCase() : `0x${contractAddress.trim().toLowerCase()}`) : undefined;
    
    // 验证地址长度（应该是 42 个字符：0x + 40 个十六进制字符）
    if (normalizedFromAddress.length !== 42) {
      throw new Error(`fromAddress 长度无效: ${normalizedFromAddress} (长度: ${normalizedFromAddress.length}, 期望: 42)`);
    }
    if (normalizedToAddress.length !== 42) {
      throw new Error(`toAddress 长度无效: ${normalizedToAddress} (长度: ${normalizedToAddress.length}, 期望: 42)`);
    }
    
    // 使用 ethers 验证地址格式
    try {
      ethers.getAddress(normalizedFromAddress); // 这会验证地址格式并返回校验和地址
      ethers.getAddress(normalizedToAddress);
      if (normalizedContractAddress) {
        ethers.getAddress(normalizedContractAddress);
      }
    } catch (addrError: any) {
      throw new Error(`地址格式无效: ${addrError.message}`);
    }
    
    console.log(`地址规范化: fromAddress=${fromAddress} -> ${normalizedFromAddress}, toAddress=${toAddress} -> ${normalizedToAddress}, contractAddress=${contractAddress || '无'} -> ${normalizedContractAddress || '无'}`);
    
    const chain = EvmChain.BSC;
    const fromAddr = normalizedFromAddress;
    const toAddr = normalizedToAddress;
    
    // 使用分页查询获取 fromAddress 的所有代币交易
    let allTxs: any[] = [];
    let cursor: string | null = null;
    let page = 1;
    const pageSize = 100; // Moralis API 默认每页最多 100 条
    
    console.log(`开始分页查询 fromAddress 的所有代币交易...`);
    console.log(`查询参数详情: address=${normalizedFromAddress}, chain=BSC, fromBlock=${startBlock || '无'}, toBlock=${endBlock || '无'}, contractAddresses=${normalizedContractAddress || '无'}`);
    
    do {
      try {
        const response = await Moralis.EvmApi.token.getWalletTokenTransfers({
          address: normalizedFromAddress, // 使用规范化的小写地址
          chain,
          fromBlock: startBlock,
          toBlock: endBlock,
          contractAddresses: normalizedContractAddress ? [normalizedContractAddress] : undefined,
          limit: pageSize,
          cursor: cursor || undefined,
        });
        
        const results = response.toJSON();
        const pageTxs = results.result || [];
        allTxs = allTxs.concat(pageTxs);
        
        // 获取下一页的 cursor
        cursor = results.cursor || null;
        
        console.log(`第 ${page} 页: 返回 ${pageTxs.length} 条记录，累计 ${allTxs.length} 条，cursor: ${cursor ? '有' : '无'}`);
        
        // 如果是第一页且返回了数据，输出第一条记录的详细信息用于调试
        if (page === 1 && pageTxs.length > 0) {
          const firstTx = pageTxs[0];
          console.log(`第一页第一条记录示例: hash=${firstTx.transaction_hash || 'N/A'}, from=${firstTx.from_address || 'N/A'}, to=${firstTx.to_address || 'N/A'}, token=${firstTx.token_symbol || 'N/A'}, value=${firstTx.value || '0'}`);
        }
        
        page++;
        
        // 添加短暂延迟，避免 API 限流（减少延迟以提高速度）
        if (cursor) {
          await new Promise(resolve => setTimeout(resolve, 100)); // 从200ms减少到100ms
        }
      } catch (error: any) {
        console.error(`分页查询第 ${page} 页失败: ${error.message}`);
        console.error(`错误详情: ${JSON.stringify(error, null, 2)}`);
        console.error(`查询参数: address=${normalizedFromAddress}, chain=BSC, fromBlock=${startBlock || '无'}, toBlock=${endBlock || '无'}, contractAddresses=${normalizedContractAddress || '无'}, cursor=${cursor || '无'}`);
        // 如果单页失败，尝试继续，但最多重试一次
        if (page === 1) {
          // 第一页失败，输出更详细的错误信息
          console.error(`第一页查询失败，这可能是地址格式问题或 API 限制`);
          throw error; // 第一页失败，直接抛出错误
        }
        break; // 后续页失败，停止分页
      }
    } while (cursor);
    
    console.log(`Moralis API 分页查询完成: 共返回 ${allTxs.length} 条代币交易记录（过滤前）`);
    
    // 如果返回 0 条记录，输出详细调试信息
    if (allTxs.length === 0) {
      console.warn(`⚠️ 警告：Moralis API 返回 0 条交易记录`);
      console.warn(`查询参数: fromAddress=${fromAddress}, toAddress=${toAddress}, contractAddress=${contractAddress || '无'}`);
      console.warn(`区块范围: startBlock=${startBlock || '无'}, endBlock=${endBlock || '无'}`);
      console.warn(`这可能意味着：1) 该地址确实没有代币交易；2) 需要检查地址格式或区块范围；3) 如果指定了 contractAddress，可能该地址没有该代币的交易`);
      
      // 如果指定了 contractAddress 但返回 0 条记录，尝试不指定 contractAddress 查询所有代币交易
      if (contractAddress) {
        console.log(`⚠️ 检测到指定了 contractAddress 但返回 0 条记录，尝试不指定 contractAddress 查询所有代币交易...`);
        try {
          const responseWithoutContract = await Moralis.EvmApi.token.getWalletTokenTransfers({
            address: normalizedFromAddress,
            chain,
            fromBlock: startBlock,
            toBlock: endBlock,
            contractAddresses: undefined, // 不指定合约地址，查询所有代币
            limit: 10, // 只查询前 10 条，用于测试
          });
          const resultsWithoutContract = responseWithoutContract.toJSON();
          const txsWithoutContract = resultsWithoutContract.result || [];
          if (txsWithoutContract.length > 0) {
            console.warn(`✅ 发现：不指定 contractAddress 时，该地址有 ${txsWithoutContract.length} 条代币交易（仅测试前10条）`);
            console.warn(`这说明该地址在该区块范围内有代币交易，但不是指定的 ${contractAddress} (vUSDT) 代币`);
            const sampleTx = txsWithoutContract[0];
            console.warn(`示例交易: token=${sampleTx.token_symbol || 'N/A'}, contractAddress=${sampleTx.address || 'N/A'}`);
          } else {
            console.warn(`⚠️ 即使不指定 contractAddress，该地址在该区块范围内也没有任何代币交易`);
          }
        } catch (testError: any) {
          console.warn(`测试查询失败: ${testError.message}`);
        }
      }
    }
    
    const transactions: Transaction[] = [];
    
    // 统计信息
    let skippedNoFrom = 0;
    let skippedNoTo = 0;
    let skippedAddressMismatch = 0;
    let skippedContractMismatch = 0;
    
    // 暂时不过滤，显示所有返回的交易记录（用于调试）
    console.log(`⚠️ 调试模式：不过滤交易，显示所有 ${allTxs.length} 条记录`);
    for (const tx of allTxs) {
      // 检查基本字段
      if (!tx.from_address) {
        skippedNoFrom++;
        console.warn(`跳过无 from_address 的交易: ${tx.transaction_hash || 'N/A'}`);
        continue;
      }
      if (!tx.to_address) {
        skippedNoTo++;
        console.warn(`跳过无 to_address 的交易: ${tx.transaction_hash || 'N/A'}`);
        continue;
      }
      
      // 暂时不过滤代币合约地址和地址匹配，显示所有交易
      // 如果指定了代币合约地址，检查交易中的代币合约地址是否匹配
      // if (contractAddress) {
      //   const txTokenContractAddr = tx.address?.toLowerCase() || '';
      //   const expectedTokenContractAddr = contractAddress.toLowerCase();
      //   if (txTokenContractAddr !== expectedTokenContractAddr) {
      //     skippedContractMismatch++;
      //     continue;
      //   }
      // }
      
      // 检查地址匹配（暂时注释掉，显示所有交易）
      // const txFrom = tx.from_address.toLowerCase();
      // const txTo = tx.to_address.toLowerCase();
      // if (txFrom !== fromAddr || txTo !== toAddr) {
      //   skippedAddressMismatch++;
      //   continue;
      // }
      
      // 处理所有交易（不过滤）
      const timestamp = parseInt(tx.block_timestamp || '0');
      const date = new Date(timestamp).toISOString().split('T')[0];
      const value = BigInt(tx.value || '0');
      const decimals = parseInt(tx.token_decimals || '18');
      const valueFormatted = ethers.formatUnits(value, decimals);
      
      // 先收集交易信息，费用信息稍后批量获取
      transactions.push({
        hash: tx.transaction_hash || '',
        from: tx.from_address || '',
        to: tx.to_address || '',
        value: value.toString(),
        valueBNB: valueFormatted,
        timestamp: Math.floor(timestamp / 1000),
        date: date,
        blockNumber: parseInt(tx.block_number || '0'),
        fee: '0', // 稍后批量获取
        feeBNB: '0', // 稍后批量获取
        tokenSymbol: tx.token_symbol || 'UNKNOWN',
        tokenName: tx.token_name || 'Unknown Token',
        tokenDecimal: tx.token_decimals || '18',
        contractAddress: tx.address?.toLowerCase() || '',
        valueFormatted: valueFormatted,
      });
    }
    
    // 批量获取交易费用（使用并发控制，避免超时和API限流）
    if (transactions.length > 0) {
      console.log(`开始批量获取 ${transactions.length} 条交易的费用信息（并发数: 10）...`);
      const concurrency = 10; // 每次最多10个并发请求
      
      for (let i = 0; i < transactions.length; i += concurrency) {
        const batch = transactions.slice(i, i + concurrency);
        const batchPromises = batch.map(async (tx) => {
          try {
            const txResponse = await Moralis.EvmApi.transaction.getTransaction({
              transactionHash: tx.hash,
              chain,
            });
            if (txResponse) {
              const txData = txResponse.toJSON();
              if (txData.gas && txData.gas_price) {
                const gasUsed = BigInt(txData.gas || '0');
                const gasPrice = BigInt(txData.gas_price || '0');
                const fee = gasUsed * gasPrice;
                tx.fee = fee.toString();
                tx.feeBNB = ethers.formatEther(fee);
              }
            }
          } catch (err) {
            // 如果获取交易费用失败，保持为0
            // 不输出警告，避免日志过多
          }
        });
        
        // 等待当前批次完成
        await Promise.all(batchPromises);
        
        // 批次之间添加短暂延迟，避免API限流
        if (i + concurrency < transactions.length) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        
        // 每处理100条交易输出一次进度
        if ((i + concurrency) % 100 === 0 || i + concurrency >= transactions.length) {
          const processed = Math.min(i + concurrency, transactions.length);
          console.log(`已处理 ${processed}/${transactions.length} 条交易的费用信息 (${Math.round(processed / transactions.length * 100)}%)`);
        }
      }
      
      console.log(`批量获取交易费用完成`);
    }
    
    // 按日期统计
    const byDate: { [date: string]: { count: number; amount: string; amountBNB: string; fee: string; feeBNB: string } } = {};
    let totalAmount = BigInt(0);
    let totalFee = BigInt(0);
    
    transactions.forEach((tx) => {
      if (!byDate[tx.date]) {
        byDate[tx.date] = { count: 0, amount: '0', amountBNB: '0', fee: '0', feeBNB: '0' };
      }
      byDate[tx.date].count++;
      byDate[tx.date].amount = (BigInt(byDate[tx.date].amount) + BigInt(tx.value)).toString();
      const currentAmountBNB = parseFloat(byDate[tx.date].amountBNB || '0');
      const txAmountBNB = parseFloat(tx.valueBNB || '0');
      byDate[tx.date].amountBNB = (currentAmountBNB + txAmountBNB).toFixed(8);
      byDate[tx.date].fee = (BigInt(byDate[tx.date].fee) + BigInt(tx.fee)).toString();
      byDate[tx.date].feeBNB = (
        parseFloat(byDate[tx.date].feeBNB) + parseFloat(tx.feeBNB)
      ).toFixed(8);
      totalAmount += BigInt(tx.value);
      totalFee += BigInt(tx.fee);
    });
    
    const totalAmountFormatted = transactions.reduce((sum, tx) => {
      return sum + parseFloat(tx.valueBNB || '0');
    }, 0);
    
    console.log(`Moralis API 查询完成: 显示所有 ${transactions.length} 笔交易（未过滤）`);
    console.log(`Moralis API 统计: 无from字段=${skippedNoFrom}, 无to字段=${skippedNoTo}, 总返回=${allTxs.length}, 成功处理=${transactions.length}`);
    console.log(`查询参数: fromAddress=${fromAddress}, toAddress=${toAddress}, contractAddress=${contractAddress || '无'}`);
    
    // 如果最终处理结果为 0，输出更详细的调试信息
    if (transactions.length === 0) {
      console.warn(`⚠️ 警告：最终处理结果为 0 笔交易`);
      console.warn(`Moralis API 返回: ${allTxs.length} 条原始记录`);
      console.warn(`跳过统计: 无from字段=${skippedNoFrom}, 无to字段=${skippedNoTo}`);
      if (allTxs.length > 0) {
        console.warn(`前3条原始记录示例:`);
        allTxs.slice(0, 3).forEach((tx, idx) => {
          console.warn(`  ${idx + 1}. hash=${tx.transaction_hash || 'N/A'}, from=${tx.from_address || 'N/A'}, to=${tx.to_address || 'N/A'}, token=${tx.token_symbol || 'N/A'}, value=${tx.value || '0'}`);
        });
      }
    } else {
      console.log(`前3条交易示例:`);
      transactions.slice(0, 3).forEach((tx, idx) => {
        console.log(`  ${idx + 1}. hash=${tx.hash}, from=${tx.from}, to=${tx.to}, token=${tx.tokenSymbol}, amount=${tx.valueBNB}`);
      });
    }
    
    // 如果指定了代币合约地址但没有找到交易，输出调试信息
    if (contractAddress && transactions.length === 0 && allTxs.length > 0) {
      console.warn(`⚠️ 警告：指定了代币合约地址 ${contractAddress}（如 vUSDT），但未找到匹配的交易`);
      console.warn(`Moralis API返回了 ${allTxs.length} 条记录，但都被过滤掉了`);
      console.warn(`过滤详情: 地址不匹配=${skippedAddressMismatch}, 代币合约地址不匹配=${skippedContractMismatch}`);
      // 输出前几条交易的示例，用于调试
      if (allTxs.length > 0) {
        const sampleTx = allTxs[0];
        console.warn(`示例交易: from=${sampleTx.from_address}, to=${sampleTx.to_address}, 代币合约地址=${sampleTx.address}`);
        console.warn(`期望: from=${fromAddr}, to=${toAddr}, 代币合约地址=${contractAddress.toLowerCase()}`);
      }
    } else if (contractAddress && allTxs.length === 0) {
      console.warn(`⚠️ 警告：指定了代币合约地址 ${contractAddress}（如 vUSDT），但Moralis API没有返回任何交易记录`);
      console.warn(`这可能意味着：1) 该地址确实没有该代币的交易；2) 需要检查地址格式或区块范围`);
    }
    
    return {
      transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
      totalCount: transactions.length,
      totalAmount: totalAmount.toString(),
      totalAmountBNB: totalAmountFormatted.toFixed(8),
      totalFee: totalFee.toString(),
      totalFeeBNB: ethers.formatEther(totalFee),
      byDate,
    };
  } catch (error: any) {
    console.error(`Moralis API 查询交易失败: ${error.message}`);
    throw error;
  }
}


/**
 * 使用 Moralis API 查询 BSC 链上所有代币余额
 */
async function getAllTokenBalancesByMoralis(address: string): Promise<TokenBalance[]> {
  try {
    await ensureMoralisInitialized();
    console.log(`使用 Moralis API 查询 BSC 链上所有代币余额: ${address}`);
    
    const chain = EvmChain.BSC;
    
    // 设置超时，避免长时间等待
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Moralis API 请求超时')), 30000); // 30秒超时
    });
    
    const apiPromise = Moralis.EvmApi.token.getWalletTokenBalances({
      address,
      chain,
    });
    
    const response = await Promise.race([apiPromise, timeoutPromise]);
    
    const balances: TokenBalance[] = [];
    const results = response.toJSON();
    
    console.log(`Moralis API 返回 ${Array.isArray(results) ? results.length : 0} 个代币结果`);
    
    // 检查是否包含 vUSDT
    const vUSDTAddress = '0xfd5840cd36d94d7229439859c0112a4185bc0255';
    let foundVUSDT = false;
    
    for (const token of results) {
      const tokenAddress = token.token_address?.toLowerCase() || '';
      const balance = BigInt(token.balance || '0');
      
      // 对于已知代币，使用 tokenInfo 中的正确 decimals（如 vUSDT 是 8，不是 18）
      // 这样可以确保余额计算正确
      const knownTokenInfo = BSC_KNOWN_TOKENS[tokenAddress];
      let decimals: number;
      let tokenDecimal: string;
      
      if (knownTokenInfo) {
        // 使用已知代币的正确 decimals
        decimals = parseInt(knownTokenInfo.decimals);
        tokenDecimal = knownTokenInfo.decimals;
        console.log(`使用已知代币 ${knownTokenInfo.symbol} 的正确 decimals: ${decimals} (Moralis 返回: ${token.decimals || 'N/A'})`);
      } else {
        // 对于未知代币，使用 Moralis 返回的 decimals
        decimals = parseInt(String(token.decimals || '18'));
        tokenDecimal = String(token.decimals || '18');
      }
      
      const balanceFormatted = ethers.formatUnits(balance, decimals);
      
      if (tokenAddress === vUSDTAddress) {
        foundVUSDT = true;
        console.log(`✅ Moralis API 找到 vUSDT: 余额 = ${balanceFormatted}, decimals = ${decimals}, 原始余额 = ${balance.toString()}`);
      }
      
      balances.push({
        contractAddress: tokenAddress,
        tokenSymbol: knownTokenInfo?.symbol || token.symbol || 'UNKNOWN',
        tokenName: knownTokenInfo?.name || token.name || 'Unknown Token',
        tokenDecimal: tokenDecimal,
        balance: balance.toString(),
        balanceFormatted: balanceFormatted,
        chain: 'BSC',
        chainId: 56,
      });
    }
    
    if (!foundVUSDT) {
      console.warn(`Moralis API 未找到 vUSDT (${vUSDTAddress})，将使用 RPC/API 方法补充查询`);
    }
    
    // 按余额从大到小排序
    balances.sort((a, b) => {
      const balanceA = parseFloat(a.balanceFormatted);
      const balanceB = parseFloat(b.balanceFormatted);
      return balanceB - balanceA;
    });
    
    console.log(`Moralis API 查询完成: 共找到 ${balances.length} 种代币`);
    return balances;
  } catch (error: any) {
    console.error(`Moralis API 查询失败: ${error.message}`);
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT') {
      console.error('Moralis API 连接错误，可能是网络问题或服务不可用');
    }
    if (error.name === 'AggregateError') {
      console.error('Moralis API 聚合错误，可能是多个连接尝试失败');
      if (error.errors && Array.isArray(error.errors)) {
        error.errors.forEach((err: any, index: number) => {
          console.error(`  错误 ${index + 1}: ${err.message || err}`);
        });
      }
    }
    if (error.stack) {
      console.error('Moralis API 错误堆栈:', error.stack.substring(0, 500));
    }
    throw error;
  }
}

/**
 * 获取指定地址之间的交易记录
 * 对于 BSC 链，优先使用 Moralis API
 */
export async function getTransactions(
  fromAddress: string,
  toAddress: string,
  startBlock?: number,
  endBlock?: number,
  startDate?: string,
  endDate?: string,
  contractAddress?: string
): Promise<TransactionStats> {
  try {
    // 如果提供了日期范围，转换为区块号
    if (startDate && !startBlock) {
      console.log(`根据开始日期查找区块: ${startDate}`);
      startBlock = await findBlockByDate(startDate, true);
      console.log(`开始区块: ${startBlock}`);
    }
    
    if (endDate && !endBlock) {
      console.log(`根据结束日期查找区块: ${endDate}`);
      endBlock = await findBlockByDate(endDate, false);
      console.log(`结束区块: ${endBlock}`);
    }
    
    // 只使用 Moralis API 查询 BSC 链交易，不再使用 BSCScan API
    console.log(`使用 Moralis API 进行 BSC 链交易统计: ${fromAddress} -> ${toAddress}${contractAddress ? ` (代币合约: ${contractAddress})` : ''}`);
    try {
      const moralisResult = await getTransactionsByMoralis(fromAddress, toAddress, startBlock, endBlock, contractAddress);
      console.log(`Moralis API 查询完成: 找到 ${moralisResult.totalCount} 笔交易（不过滤，显示所有记录）`);
      
      // 如果指定了 contractAddress 但返回 0 条交易，自动尝试查询所有代币交易
      if (contractAddress && moralisResult.totalCount === 0) {
        console.log(`⚠️ 指定了 contractAddress 但返回 0 条交易，自动尝试查询所有代币交易...`);
        try {
          const allTokensResult = await getTransactionsByMoralis(fromAddress, toAddress, startBlock, endBlock, undefined);
          if (allTokensResult.totalCount > 0) {
            console.log(`✅ 发现：不指定 contractAddress 时，找到 ${allTokensResult.totalCount} 笔交易`);
            console.log(`⚠️ 建议：如果只想查询 vUSDT 交易，请确认该地址在该日期范围内确实有 vUSDT 交易`);
            // 返回所有代币的交易结果，而不是空结果
            return allTokensResult;
          }
        } catch (fallbackError: any) {
          console.warn(`回退查询失败: ${fallbackError.message}`);
        }
      }
      
      return moralisResult;
    } catch (moralisError: any) {
      console.error(`Moralis API 查询失败: ${moralisError.message}`);
      throw new Error(`Moralis API 查询失败: ${moralisError.message}。请检查网络连接或稍后重试。`);
    }
  } catch (error: any) {
    console.error('Error in getTransactions:', error);
    throw new Error(`Failed to fetch transactions: ${error.message}`);
  }
}

/**
 * BSC 链上已知的重要代币合约地址（用于确保这些代币被查询，即使没有交易记录）
 */
const BSC_KNOWN_TOKENS: { [address: string]: { symbol: string; name: string; decimals: string } } = {
  '0xfd5840cd36d94d7229439859c0112a4185bc0255': {
    symbol: 'vUSDT',
    name: 'Venus USDT',
    decimals: '8',
  },
  '0x55d398326f99059ff775485246999027b3197955': {
    symbol: 'USDT',
    name: 'Tether USD',
    decimals: '18',
  },
  '0xe9e7cea3dedca5984780bafc599bd69add087d56': {
    symbol: 'BUSD',
    name: 'Binance USD',
    decimals: '18',
  },
  '0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82': {
    symbol: 'CAKE',
    name: 'PancakeSwap Token',
    decimals: '18',
  },
};

/**
 * 使用 HTTP RPC 查询指定链上所有 ERC-20/BEP-20 代币余额（内部实现，不包含 Moralis API 调用）
 */
async function getAllTokenBalancesByRPCInternal(address: string, chainKey: string = 'bsc'): Promise<TokenBalance[]> {
  const chain = EVM_CHAINS[chainKey as keyof typeof EVM_CHAINS] || EVM_CHAINS.bsc;
  
  try {
    console.log(`使用 HTTP RPC 查询 ${chain.name} 链上所有代币余额: ${address}`);
    
    // 首先通过区块浏览器 API 获取所有代币交易记录，提取代币合约地址
    // 然后使用 HTTP RPC 查询每个代币的余额
    const pageSize = 10000;
    let allTransactions: any[] = [];
    let page = 1;
    let hasMore = true;
    const uniqueTokenAddresses = new Set<string>();
    const tokenInfoMap = new Map<string, { symbol: string; name: string; decimals: string }>();
    
    // 对于 BSC 链，添加已知的重要代币到查询列表
    if (chainKey === 'bsc') {
      for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
        uniqueTokenAddresses.add(tokenAddr.toLowerCase());
        tokenInfoMap.set(tokenAddr.toLowerCase(), tokenInfo);
      }
      console.log(`[${chain.name}] 已添加 ${Object.keys(BSC_KNOWN_TOKENS).length} 个已知代币到查询列表（包括 vUSDT）`);
    }
    
    // 直接使用 tokentx 交易记录发现代币（免费 API 支持，跳过 tokenlist）
    console.log(`[${chain.name}] 使用 tokentx API 方法发现代币...`);
    try {
      // 分页获取所有代币交易（用于发现代币）
      while (hasMore) {
        const params: Record<string, string> = {
          module: 'account',
          action: 'tokentx',
          address: address.toLowerCase(),
          sort: 'desc',
          page: page.toString(),
          offset: pageSize.toString(),
        };
        
        console.log(`[${chain.name}] 查询第 ${page} 页代币交易（每页 ${pageSize} 条）...`);
        try {
          // 对于以太坊链，使用 callBSCScanAPI（V2 API + chainid=1，免费 API 要求）
          // 对于 BSC 链，使用 callChainExplorerAPI（会使用 BSCScan BSC API）
          // 对于其他链，使用 callChainExplorerAPI
          const apiResult = (chainKey === 'ethereum')
            ? await callBSCScanAPI(params, '1')
            : await callChainExplorerAPI(chainKey, params);
          
          if (!apiResult || !Array.isArray(apiResult) || apiResult.length === 0) {
            hasMore = false;
            break;
          }
          
          allTransactions = allTransactions.concat(apiResult);
          
          // 提取所有唯一的代币合约地址和代币信息
          for (const tx of apiResult) {
            if (tx.contractAddress) {
              const contractAddr = tx.contractAddress.toLowerCase();
              uniqueTokenAddresses.add(contractAddr);
              
              if (!tokenInfoMap.has(contractAddr)) {
                tokenInfoMap.set(contractAddr, {
                  symbol: tx.tokenSymbol || 'UNKNOWN',
                  name: tx.tokenName || 'Unknown Token',
                  decimals: tx.tokenDecimal || '18',
                });
              }
            }
          }
          
          console.log(`[${chain.name}] 第 ${page} 页返回 ${apiResult.length} 条记录，累计找到 ${uniqueTokenAddresses.size} 种代币`);
          
          if (apiResult.length < pageSize) {
            hasMore = false;
          } else {
            page++;
            // 减少延迟，提高速度
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (pageError: any) {
          console.warn(`[${chain.name}] 第 ${page} 页查询失败: ${pageError.message}`);
          // 如果单页失败，尝试继续下一页，但最多重试一次
          if (page === 1) {
            // 第一页就失败，说明 API 可能完全不可用
            hasMore = false;
            break;
          } else {
            // 后续页失败，停止分页
            hasMore = false;
            break;
          }
        }
      }
    } catch (tokentxError: any) {
      console.warn(`[${chain.name}] tokentx API 调用失败: ${tokentxError.message}`);
      // 如果 API 失败，继续执行，但 uniqueTokenAddresses 可能为空
    }
    
    console.log(`[${chain.name}] 📊 共找到 ${uniqueTokenAddresses.size} 种不同的代币，开始查询余额...`);
    if (uniqueTokenAddresses.size === 0) {
      console.warn(`[${chain.name}] ⚠️ 警告：未发现任何代币！这可能是因为：1) API 查询失败；2) 该地址确实没有代币交易记录`);
      return [];
    }
    
    // 使用 RPC 或区块浏览器 API 查询每个代币的余额
    const tokenBalances: TokenBalance[] = [];
    const tokenAddressesArray = Array.from(uniqueTokenAddresses);
    
    // 提高并发数量，加快查询速度
    const concurrency = 10; // 提高并发数量
    const promises: Promise<TokenBalance | null>[] = [];
    
    for (let i = 0; i < tokenAddressesArray.length; i++) {
      const contractAddress = tokenAddressesArray[i];
      const promise = (async () => {
        // 获取代币信息（用于后续处理）
        const tokenInfo = tokenInfoMap.get(contractAddress);
        const isKnownToken = !!tokenInfo;
        const isVUSDT = contractAddress.toLowerCase() === '0xfd5840cd36d94d7229439859c0112a4185bc0255';
        
        // 对于 BSC 链，不使用 API 查询，只使用 RPC 查询
        // 对于其他链（如 Ethereum），可以使用 API 查询作为备选
        let result: TokenBalance | null = null;
        
        // 直接使用 RPC 查询（对于所有代币，包括 vUSDT）
        result = await getTokenBalanceByRPC(address, contractAddress, chainKey);
        
        // 对于非 BSC 链，如果 RPC 查询失败，可以尝试使用 API 查询作为备选
        // 对于 BSC 链，只使用 RPC，不使用 API
        if (chainKey !== 'bsc' && (result === null || (result && result.balance === '0'))) {
          try {
            // 只对非 BSC 链使用 API 查询
            const balanceParams = {
              module: 'account',
              action: 'tokenbalance',
              contractaddress: contractAddress.toLowerCase(),
              address: address.toLowerCase(),
              tag: 'latest',
            };
            console.log(`[${chain.name}] RPC 查询失败或余额为 0，尝试使用 API 查询: ${contractAddress} (地址: ${address}, 代币: ${tokenInfo?.symbol || 'UNKNOWN'})`);
            const balanceResult = (chainKey === 'ethereum')
              ? await callBSCScanAPI(balanceParams, '1')
              : await callChainExplorerAPI(chainKey, balanceParams);
            
            // 即使余额为 0，也要返回代币信息
            const balanceStr = String(balanceResult || '0');
            const balance = BigInt(balanceStr);
            // 使用 tokenInfo 中的 decimals（对于 vUSDT 是 8），如果没有则使用默认值 18
            const decimals = parseInt(tokenInfo?.decimals || '18');
            const balanceFormatted = ethers.formatUnits(balance, decimals);
            
            if (isVUSDT) {
              console.log(`✅ [${chain.name}] vUSDT API 查询结果: 余额 = ${balanceFormatted} (原始值: ${balanceStr}, decimals: ${decimals})`);
            } else {
              console.log(`[${chain.name}] API 查询结果: ${tokenInfo?.symbol || 'UNKNOWN'} 余额 = ${balanceFormatted} (原始值: ${balanceStr}, decimals: ${decimals})`);
            }
            
            result = {
              contractAddress: contractAddress.toLowerCase(),
              tokenSymbol: tokenInfo?.symbol || 'UNKNOWN',
              tokenName: tokenInfo?.name || 'Unknown Token',
              tokenDecimal: tokenInfo?.decimals || '18',
              balance: balance.toString(),
              balanceFormatted: balanceFormatted,
              chain: chain.name,
              chainId: chain.chainId,
            };
          } catch (apiError: any) {
            // API 查询失败，记录详细错误（只对非 BSC 链）
            console.warn(`[${chain.name}] API 查询也失败: ${contractAddress} (${tokenInfo?.symbol || 'UNKNOWN'}), 错误: ${apiError.message}`);
          }
        }
        
        // 对于已知代币，如果所有查询都失败，至少返回代币信息（余额为 0）
        if (result === null && tokenInfo) {
          result = {
            contractAddress: contractAddress.toLowerCase(),
            tokenSymbol: tokenInfo.symbol || 'UNKNOWN',
            tokenName: tokenInfo.name || 'Unknown Token',
            tokenDecimal: tokenInfo.decimals || '18',
            balance: '0',
            balanceFormatted: '0.0',
            chain: chain.name,
            chainId: chain.chainId,
          };
        } else if (result && tokenInfo) {
          // 如果 RPC 查询成功，但返回的代币信息不完整，使用 tokenInfoMap 中的信息补充
          // 特别是对于已知代币，确保使用正确的 symbol、name 和 decimals
          if (result.tokenSymbol === 'UNKNOWN' || result.tokenName === 'Unknown Token') {
            result.tokenSymbol = tokenInfo.symbol || result.tokenSymbol;
            result.tokenName = tokenInfo.name || result.tokenName;
          }
          // 对于已知代币，始终使用 tokenInfo 中的 decimals（如 vUSDT 是 8，不是 18）
          if (tokenInfo.decimals) {
            const correctDecimals = parseInt(tokenInfo.decimals);
            const currentDecimals = parseInt(result.tokenDecimal);
            if (correctDecimals !== currentDecimals) {
              // 重新计算余额（使用正确的 decimals）
              const balanceBigInt = BigInt(result.balance);
              result.balanceFormatted = ethers.formatUnits(balanceBigInt, correctDecimals);
              result.tokenDecimal = tokenInfo.decimals;
              console.log(`[${chain.name}] 修正 ${tokenInfo.symbol} 的 decimals: ${currentDecimals} -> ${correctDecimals}, 余额: ${result.balanceFormatted}`);
            }
          }
        }
        
        // 对于已知代币，如果所有查询都失败，至少返回代币信息（余额为 0）
        // 注意：对于 BSC 链，我们已经只使用 RPC，所以这里主要是处理 RPC 查询失败的情况
        if (result === null && tokenInfo) {
          result = {
            contractAddress: contractAddress.toLowerCase(),
            tokenSymbol: tokenInfo.symbol || 'UNKNOWN',
            tokenName: tokenInfo.name || 'Unknown Token',
            tokenDecimal: tokenInfo.decimals || '18',
            balance: '0',
            balanceFormatted: '0.0',
            chain: chain.name,
            chainId: chain.chainId,
          };
        }
        
        return result;
      })();
      
      promises.push(promise);
      
      // 当达到并发限制时，等待一批完成
      if (promises.length >= concurrency || i === tokenAddressesArray.length - 1) {
        const results = await Promise.all(promises);
        for (const result of results) {
          if (result !== null) {
            tokenBalances.push(result);
          }
        }
        promises.length = 0; // 清空数组
      }
    }
    
    // 确保所有已知代币（特别是 vUSDT）都被包含，即使余额为 0 或查询失败
    if (chainKey === 'bsc') {
      const existingAddresses = new Set(tokenBalances.map(t => t.contractAddress.toLowerCase()));
      for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
        const addrLower = tokenAddr.toLowerCase();
        if (!existingAddresses.has(addrLower)) {
          const isVUSDT = addrLower === '0xfd5840cd36d94d7229439859c0112a4185bc0255';
          
          // 对于 BSC 链，只使用 RPC 查询，不使用 API
          // 尝试使用 RPC 查询余额
          try {
            console.log(`[${chain.name}] ${tokenInfo.symbol} 不在结果中，尝试使用 RPC 查询...`);
            const rpcResult = await getTokenBalanceByRPC(address, addrLower, chainKey);
            if (rpcResult) {
              tokenBalances.push(rpcResult);
              console.log(`✅ [${chain.name}] ${tokenInfo.symbol} RPC 查询成功: 余额 = ${rpcResult.balanceFormatted}`);
            } else {
              // RPC 查询失败，添加代币信息（余额为 0）
              tokenBalances.push({
                contractAddress: addrLower,
                tokenSymbol: tokenInfo.symbol,
                tokenName: tokenInfo.name,
                tokenDecimal: tokenInfo.decimals,
                balance: '0',
                balanceFormatted: '0.0',
                chain: chain.name,
                chainId: chain.chainId,
              });
            }
          } catch (rpcError: any) {
            console.warn(`[${chain.name}] ${tokenInfo.symbol} RPC 查询失败: ${rpcError.message}`);
            // 即使查询失败，也添加代币信息（余额为 0），确保它出现在结果中
            tokenBalances.push({
              contractAddress: addrLower,
              tokenSymbol: tokenInfo.symbol,
              tokenName: tokenInfo.name,
              tokenDecimal: tokenInfo.decimals,
              balance: '0',
              balanceFormatted: '0.0',
              chain: chain.name,
              chainId: chain.chainId,
            });
          }
          
          // 对于其他已知代币，直接添加（余额为 0）
          if (false) { // 这个分支已经不需要了，保留代码结构
            // 对于其他已知代币，直接添加（余额为 0）
            console.log(`[${chain.name}] 添加已知代币到结果: ${tokenInfo.symbol} (${addrLower})`);
            tokenBalances.push({
              contractAddress: addrLower,
              tokenSymbol: tokenInfo.symbol,
              tokenName: tokenInfo.name,
              tokenDecimal: tokenInfo.decimals,
              balance: '0',
              balanceFormatted: '0.0',
              chain: chain.name,
              chainId: chain.chainId,
            });
          }
        }
      }
    }
    
    // 按余额从大到小排序
    tokenBalances.sort((a, b) => {
      const balanceA = parseFloat(a.balanceFormatted);
      const balanceB = parseFloat(b.balanceFormatted);
      return balanceB - balanceA;
    });
    
    console.log(`${chain.name} HTTP RPC 查询完成: 共找到 ${tokenBalances.length} 种代币`);
    return tokenBalances;
  } catch (error: any) {
    console.error(`${chain.name} HTTP RPC 查询所有代币余额失败: ${error.message}`);
    throw error;
  }
}

/**
 * 使用 HTTP RPC 查询指定链上所有 ERC-20/BEP-20 代币余额（公开接口，包含 Moralis API 调用）
 */
async function getAllTokenBalancesByRPC(address: string, chainKey: string = 'bsc'): Promise<TokenBalance[]> {
  // 对于 BSC 链，优先使用 Moralis API，然后合并 RPC 方法的结果
  if (chainKey === 'bsc') {
    try {
      console.log(`尝试使用 Moralis API 查询 BSC 链上所有代币余额: ${address}`);
      const moralisBalances = await getAllTokenBalancesByMoralis(address);
      
      // Moralis API 查询成功，但可能遗漏一些代币（如余额为 0 或未被索引的）
      // 继续使用 RPC 方法查询，然后合并结果
      console.log(`Moralis API 找到 ${moralisBalances.length} 种代币，继续使用 RPC 方法补充查询...`);
      
      try {
        const rpcBalances = await getAllTokenBalancesByRPCInternal(address, chainKey);
        
        // 合并结果：以 Moralis 的结果为主，RPC 的结果作为补充
        const moralisAddresses = new Set(moralisBalances.map(t => t.contractAddress.toLowerCase()));
        const mergedBalances = [...moralisBalances];
        
        // 检查 Moralis 是否包含 vUSDT
        const vUSDTAddress = '0xfd5840cd36d94d7229439859c0112a4185bc0255';
        const moralisHasVUSDT = moralisAddresses.has(vUSDTAddress);
        console.log(`Moralis 是否包含 vUSDT: ${moralisHasVUSDT}`);
        
        // 添加 RPC 方法找到但 Moralis 没有的代币
        // 特别关注 vUSDT，如果 Moralis 没有，优先使用 RPC 的结果
        for (const rpcToken of rpcBalances) {
          const rpcAddress = rpcToken.contractAddress.toLowerCase();
          if (!moralisAddresses.has(rpcAddress)) {
            mergedBalances.push(rpcToken);
            if (rpcAddress === vUSDTAddress) {
              console.log(`✅ RPC 方法找到 vUSDT: 余额 = ${rpcToken.balanceFormatted}`);
            } else {
              console.log(`RPC 方法补充发现代币: ${rpcToken.tokenSymbol} (${rpcToken.contractAddress})`);
            }
          } else if (rpcAddress === vUSDTAddress) {
            // 如果 Moralis 和 RPC 都有 vUSDT，比较余额和 decimals
            // 优先使用 RPC 的结果，因为它直接查询链上数据，更准确
            const moralisVUSDT = moralisBalances.find(t => t.contractAddress.toLowerCase() === vUSDTAddress);
            if (moralisVUSDT) {
              const moralisBalance = parseFloat(moralisVUSDT.balanceFormatted);
              const rpcBalance = parseFloat(rpcToken.balanceFormatted);
              const moralisDecimals = parseInt(moralisVUSDT.tokenDecimal);
              const rpcDecimals = parseInt(rpcToken.tokenDecimal);
              
              // 检查 decimals 是否正确（vUSDT 应该是 8）
              const correctDecimals = 8;
              const moralisDecimalsCorrect = moralisDecimals === correctDecimals;
              const rpcDecimalsCorrect = rpcDecimals === correctDecimals;
              
              // 如果 RPC 的 decimals 正确，或者 RPC 的余额更大，使用 RPC 的结果
              if (rpcDecimalsCorrect && !moralisDecimalsCorrect) {
                console.log(`⚠️ vUSDT decimals 不一致: Moralis=${moralisDecimals}, RPC=${rpcDecimals}, 使用 RPC 结果（decimals 正确）`);
                const index = mergedBalances.findIndex(t => t.contractAddress.toLowerCase() === vUSDTAddress);
                if (index >= 0) {
                  mergedBalances[index] = rpcToken;
                }
              } else if (Math.abs(rpcBalance - moralisBalance) > 0.01) {
                // 如果余额差异较大（超过 0.01），使用 RPC 的结果
                console.log(`⚠️ vUSDT 余额不一致: Moralis=${moralisBalance}, RPC=${rpcBalance}, 使用 RPC 结果`);
                const index = mergedBalances.findIndex(t => t.contractAddress.toLowerCase() === vUSDTAddress);
                if (index >= 0) {
                  mergedBalances[index] = rpcToken;
                }
              } else {
                console.log(`✅ vUSDT 余额一致: ${rpcBalance} (Moralis 和 RPC 结果相同)`);
              }
            }
          }
        }
        
        // 确保所有已知代币（特别是 vUSDT）都被包含，即使余额为 0
        const mergedAddresses = new Set(mergedBalances.map(t => t.contractAddress.toLowerCase()));
        for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
          const addrLower = tokenAddr.toLowerCase();
          if (!mergedAddresses.has(addrLower)) {
            // 已知代币不在结果中，添加它（即使余额为 0）
            console.log(`添加已知代币到结果: ${tokenInfo.symbol} (${addrLower})`);
            mergedBalances.push({
              contractAddress: addrLower,
              tokenSymbol: tokenInfo.symbol,
              tokenName: tokenInfo.name,
              tokenDecimal: tokenInfo.decimals,
              balance: '0',
              balanceFormatted: '0.0',
              chain: 'BSC',
              chainId: 56,
            });
          }
        }
        
        // 按余额从大到小排序
        mergedBalances.sort((a, b) => {
          const balanceA = parseFloat(a.balanceFormatted);
          const balanceB = parseFloat(b.balanceFormatted);
          return balanceB - balanceA;
        });
        
        console.log(`合并后共找到 ${mergedBalances.length} 种代币（Moralis: ${moralisBalances.length}, RPC 补充: ${mergedBalances.length - moralisBalances.length}）`);
        return mergedBalances;
      } catch (rpcError: any) {
        console.warn(`RPC 方法补充查询失败，仅返回 Moralis 结果: ${rpcError.message}`);
        if (rpcError.stack) {
          console.warn(`RPC 方法错误堆栈: ${rpcError.stack.substring(0, 300)}`);
        }
        // 如果 RPC 方法失败，至少返回 Moralis 的结果
        // 但确保所有已知代币（特别是 vUSDT）都被包含
        const moralisAddresses = new Set(moralisBalances.map(t => t.contractAddress.toLowerCase()));
        const finalBalances = [...moralisBalances];
        
        for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
          const addrLower = tokenAddr.toLowerCase();
          if (!moralisAddresses.has(addrLower)) {
            console.log(`添加已知代币到结果: ${tokenInfo.symbol} (${addrLower})`);
            finalBalances.push({
              contractAddress: addrLower,
              tokenSymbol: tokenInfo.symbol,
              tokenName: tokenInfo.name,
              tokenDecimal: tokenInfo.decimals,
              balance: '0',
              balanceFormatted: '0.0',
              chain: 'BSC',
              chainId: 56,
            });
          }
        }
        
        return finalBalances;
      }
    } catch (moralisError: any) {
      console.warn(`Moralis API 查询失败，回退到 RPC 方法: ${moralisError.message}`);
      if (moralisError.stack) {
        console.warn(`Moralis API 错误堆栈: ${moralisError.stack.substring(0, 300)}`);
      }
      // 继续使用 RPC 方法
      try {
        const rpcBalances = await getAllTokenBalancesByRPCInternal(address, chainKey);
        
        // 确保所有已知代币（特别是 vUSDT）都被包含
        const rpcAddresses = new Set(rpcBalances.map(t => t.contractAddress.toLowerCase()));
        const finalBalances = [...rpcBalances];
        
        for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
          const addrLower = tokenAddr.toLowerCase();
          if (!rpcAddresses.has(addrLower)) {
            console.log(`添加已知代币到结果: ${tokenInfo.symbol} (${addrLower})`);
            finalBalances.push({
              contractAddress: addrLower,
              tokenSymbol: tokenInfo.symbol,
              tokenName: tokenInfo.name,
              tokenDecimal: tokenInfo.decimals,
              balance: '0',
              balanceFormatted: '0.0',
              chain: 'BSC',
              chainId: 56,
            });
          }
        }
        
        return finalBalances;
      } catch (rpcError: any) {
        console.error(`RPC 方法也失败: ${rpcError.message}`);
        if (rpcError.stack) {
          console.error(`RPC 方法错误堆栈: ${rpcError.stack.substring(0, 300)}`);
        }
        // 即使 RPC 方法失败，也至少返回已知代币（特别是 vUSDT）
        console.log('RPC 方法失败，返回已知代币列表');
        const knownTokenBalances: TokenBalance[] = [];
        for (const [tokenAddr, tokenInfo] of Object.entries(BSC_KNOWN_TOKENS)) {
          knownTokenBalances.push({
            contractAddress: tokenAddr.toLowerCase(),
            tokenSymbol: tokenInfo.symbol,
            tokenName: tokenInfo.name,
            tokenDecimal: tokenInfo.decimals,
            balance: '0',
            balanceFormatted: '0.0',
            chain: 'BSC',
            chainId: 56,
          });
        }
        return knownTokenBalances;
      }
    }
  }
  
  // 对于非 BSC 链，或 Moralis API 失败时，直接使用 RPC 方法
  try {
    return await getAllTokenBalancesByRPCInternal(address, chainKey);
  } catch (error: any) {
    console.error(`${chainKey} 链 RPC 查询失败: ${error.message}`);
    if (error.stack) {
      console.error(`错误堆栈: ${error.stack.substring(0, 300)}`);
    }
    // 即使失败，也返回空数组而不是抛出错误
    return [];
  }
}

/**
 * 获取钱包所有代币余额（只支持 BSC 链）
 */
export async function getBalance(address: string, chain?: 'ethereum' | 'bsc' | 'polygon' | 'arbitrum' | 'optimism' | 'avalanche' | 'base' | 'all'): Promise<TokenBalance[]> {
  try {
    // 默认只查询 BSC 链，忽略其他链
    const chainToQuery = chain || 'bsc';
    
    // 如果指定了 'all'，也强制只查询 BSC 链
    const finalChain = chainToQuery === 'all' ? 'bsc' : chainToQuery;
    
    // 只查询 BSC 链，忽略其他链
    if (finalChain === 'bsc') {
      try {
        console.log(`查询 BSC 链上所有代币余额`);
        const balances = await getAllTokenBalancesByRPC(address, 'bsc');
        return balances;
      } catch (error: any) {
        console.warn(`BSC 链查询失败: ${error.message}`);
        return [];
      }
    }
    
    // 如果指定了非 BSC 链，返回空数组（不再查询其他链）
    console.log(`跳过非 BSC 链查询: ${finalChain}，系统只支持 BSC 链`);
    return [];
    
    // 以下代码已废弃，保留以防万一
    if (false && chainToQuery === 'all') {
      console.log('查询所有支持的 EVM 链上的代币余额（并行查询）...');
      const chainKeys = Object.keys(EVM_CHAINS) as Array<keyof typeof EVM_CHAINS>;
      
      // 并行查询所有链（真正的并行，不限制并发数量）
      const promises = chainKeys.map(async (chainKey) => {
        try {
          console.log(`[并行] 开始查询 ${EVM_CHAINS[chainKey].name} 链...`);
          const balances = await getAllTokenBalancesByRPC(address, chainKey);
          console.log(`[并行] ${EVM_CHAINS[chainKey].name} 链查询完成: 找到 ${balances.length} 种代币`);
          return { chainKey, balances, success: true };
        } catch (error: any) {
          console.warn(`[并行] ${EVM_CHAINS[chainKey].name} 链查询失败: ${error.message}`);
          if (error.stack) {
            console.warn(`[并行] ${EVM_CHAINS[chainKey].name} 链错误堆栈: ${error.stack.substring(0, 300)}`);
          }
          return { chainKey, balances: [], success: false, error: error.message };
        }
      });
      
      // 使用 Promise.allSettled 确保即使某些链失败，其他链的结果也能返回
      const results = await Promise.allSettled(promises);
      const allBalances: TokenBalance[] = [];
      let successCount = 0;
      let failCount = 0;
      
      for (const result of results) {
        if (result.status === 'fulfilled') {
          const { balances, success, chainKey } = (result as PromiseFulfilledResult<any>).value;
          if (success) {
            allBalances.push(...balances);
            successCount++;
          } else {
            failCount++;
            console.warn(`[并行] ${EVM_CHAINS[chainKey as keyof typeof EVM_CHAINS].name} 链查询失败，已跳过`);
          }
        } else if (result.status === 'rejected') {
          failCount++;
          const reason = (result as PromiseRejectedResult).reason;
          console.error(`[并行] 链查询被拒绝: ${reason}`);
        }
      }
      
      console.log(`[并行] 查询完成: 成功 ${successCount} 个链，失败 ${failCount} 个链，共找到 ${allBalances.length} 种代币`);
      
      // 按链和余额排序
      allBalances.sort((a, b) => {
        // 先按链排序
        if (a.chain !== b.chain) {
          return (a.chain || '').localeCompare(b.chain || '');
        }
        // 同链内按余额排序
        const balanceA = parseFloat(a.balanceFormatted);
        const balanceB = parseFloat(b.balanceFormatted);
        return balanceB - balanceA;
      });
      
      console.log(`所有链查询完成: 共找到 ${allBalances.length} 种代币`);
      return allBalances;
    }
    
    return [];
  } catch (error: any) {
    console.error('Error in getBalance:', error);
    if (error.stack) {
      console.error('Error stack:', error.stack);
    }
    // 即使发生未预期的错误，也返回空数组而不是抛出错误
    // 这样可以确保前端不会因为服务器错误而崩溃
    console.warn('返回空数组以避免前端崩溃');
    return [];
  }
}

/**
 * 获取钱包中特定代币的余额（优先使用 WebSocket RPC，失败则使用 BSCScan API）
 */
export async function getTokenBalance(address: string, contractAddress: string): Promise<TokenBalance | null> {
  try {
    // 优先使用 HTTP RPC 查询（直接查询 BSC 链）
    console.log(`尝试使用 HTTP RPC 查询代币余额: ${address}, 合约: ${contractAddress}`);
    const rpcResult = await getTokenBalanceByRPC(address, contractAddress);
    
    if (rpcResult !== null) {
      console.log('HTTP RPC 查询成功');
      return rpcResult;
    }
    
    // 如果 HTTP RPC 失败，回退到 BSCScan API
    console.log('HTTP RPC 查询失败，尝试使用 BSCScan API');
    
    // 首先尝试从交易记录中获取代币信息
    // 查询该地址的代币交易，找到该合约的代币信息
    const params: Record<string, string> = {
      module: 'account',
      action: 'tokentx',
      address: address.toLowerCase(),
      contractaddress: contractAddress.toLowerCase(),
      sort: 'desc',
      page: '1',
      offset: '1', // 只需要一条记录来获取代币信息
    };
    
    let tokenInfo: { symbol: string; name: string; decimals: string } | undefined;
    try {
      const txResult = await callBSCScanAPI(params, '1');
      if (txResult && Array.isArray(txResult) && txResult.length > 0) {
        const tx = txResult[0];
        tokenInfo = {
          symbol: tx.tokenSymbol || 'UNKNOWN',
          name: tx.tokenName || 'Unknown Token',
          decimals: tx.tokenDecimal || '18',
        };
        console.log(`从交易记录中获取代币信息: ${tokenInfo.symbol} (${tokenInfo.name}), 小数位: ${tokenInfo.decimals}`);
      }
    } catch (err: any) {
      console.warn(`无法从交易记录中获取代币信息: ${err.message}`);
    }
    
    // 查询代币余额
    return await getTokenBalanceByAPI(address, contractAddress, tokenInfo);
  } catch (error: any) {
    console.error('Error in getTokenBalance:', error);
    throw new Error(`Failed to fetch token balance: ${error.message}`);
  }
}

/**
 * 通过交易哈希查询交易详情（使用BSCScan API V2）
 */
export async function getTransactionByHash(txHash: string): Promise<any> {
  try {
    console.log(`使用BSCScan API V2查询交易: ${txHash}`);
    
    const params: Record<string, string> = {
      module: 'proxy',
      action: 'eth_getTransactionByHash',
      txhash: txHash,
    };
    
    const result = await callBSCScanAPI(params, '1');
    
    // proxy API 返回的是 JSON-RPC 格式：{jsonrpc: "2.0", id: 1, result: ...}
    if (result && typeof result === 'object' && 'result' in result) {
      if (result.result === null) {
        throw new Error('Transaction not found');
      }
      return result.result;
    }
    
    return result;
  } catch (error: any) {
    console.error('Error in getTransactionByHash:', error);
    throw new Error(`Failed to fetch transaction: ${error.message}`);
  }
}



