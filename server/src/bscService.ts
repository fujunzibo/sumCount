import { ethers } from 'ethers';
import axios from 'axios';
import http from 'http';
import https from 'https';

// BSCScan API配置 (V2) - 使用 etherscan.io 域名
const BSCSCAN_API_KEY = 'Z7J6X53SBVTZYBR5QSXPQQHNF3165ECZAE';
const BSCSCAN_API_URL = 'https://api.etherscan.io/v2/api';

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

/**
 * 调用BSCScan API V2（使用 axios，支持更好的超时控制和重试）
 */
async function callBSCScanAPI(params: Record<string, string>): Promise<any> {
  const url = new URL(BSCSCAN_API_URL);
  // BSCScan API V2 需要 chainid 参数
  url.searchParams.append('chainid', '1');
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

    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message || `RPC error: ${JSON.stringify(data.error)}`);
    }
    
    return data.result;
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('请求超时');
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
}

// USDT 合约地址（BSC 主网）
const USDT_CONTRACT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';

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
    
    // 如果余额为0，返回null
    if (balance === 0n) {
      return null;
    }
    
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
 * 使用BSCScan API获取所有BEP-20代币余额
 */
async function getAllTokenBalancesByAPI(address: string): Promise<TokenBalance[]> {
  try {
    console.log(`使用BSCScan API查询所有BEP-20代币余额: ${address}`);
    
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
    
    console.log(`查询完成: 共找到 ${tokenBalances.length} 种有余额的代币`);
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
    providerInstance = new ethers.JsonRpcProvider(BSC_RPC_URLS[currentProviderIndex]);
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
  endBlock?: number
): Promise<TransactionStats> {
  try {
    console.log(`使用BSCScan API查询BEP-20代币交易: ${fromAddress} -> ${toAddress}`);
    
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
      
      if (startBlock !== undefined) {
        params.startblock = startBlock.toString();
      }
      if (endBlock !== undefined) {
        params.endblock = endBlock.toString();
      }
      
      console.log(`查询第 ${page} 页代币交易（每页 ${pageSize} 条）...`);
      const apiResult = await callBSCScanAPI(params);
      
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
        const txListResult = await callBSCScanAPI(txListParams);
        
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
    console.log(`BSCScan API查询完成，共查询 ${totalPages} 页，API返回 ${apiResult.length} 条记录，过滤后找到 ${transactions.length} 笔匹配交易（from: ${fromAddress}, to: ${toAddress}）`);
    console.log(`过滤统计: 无from字段=${skippedNoFrom}, 无to字段=${skippedNoTo}, 地址不匹配=${skippedAddressMismatch}, 无费用交易=${skippedNoFee}`);
    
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
 * 获取指定地址之间的交易记录
 * 仅使用BSCScan API进行统计
 */
export async function getTransactions(
  fromAddress: string,
  toAddress: string,
  startBlock?: number,
  endBlock?: number,
  startDate?: string,
  endDate?: string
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
    
    // 仅使用BSCScan API进行统计
    console.log('使用BSCScan API进行交易统计');
    return await getTransactionsByAPI(fromAddress, toAddress, startBlock, endBlock);
  } catch (error: any) {
    console.error('Error in getTransactions:', error);
    throw new Error(`Failed to fetch transactions: ${error.message}`);
  }
}

/**
 * 获取钱包所有BEP-20代币余额（仅使用BSCScan API）
 */
export async function getBalance(address: string): Promise<TokenBalance[]> {
  try {
    // 仅使用BSCScan API查询所有BEP-20代币余额
    console.log('使用BSCScan API查询所有BEP-20代币余额');
    return await getAllTokenBalancesByAPI(address);
  } catch (error: any) {
    console.error('Error in getBalance:', error);
    throw new Error(`Failed to fetch token balances: ${error.message}`);
  }
}

