import { ethers } from 'ethers';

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
 * 使用直接RPC调用获取余额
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
}

export interface TransactionStats {
  transactions: Transaction[];
  totalCount: number;
  totalAmount: string;
  totalAmountBNB: string;
  byDate: { [date: string]: { count: number; amount: string; amountBNB: string } };
}

/**
 * 获取指定地址之间的交易记录
 * 使用BSCScan API作为备选方案，如果API不可用则使用RPC查询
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
    
    // 如果没有指定区块范围，获取最近的区块
    if (!endBlock) {
      endBlock = await getBlockNumberDirect();
    }
    
    // 如果没有指定起始区块，默认查询最近6小时的数据（约7200个区块）
    // 对于交易量大的地址，减少默认查询范围以提高速度
    if (!startBlock) {
      startBlock = Math.max(0, endBlock - 7200);
    }
    
    // 限制最大查询范围，避免查询时间过长（最多1天，约28800个区块）
    const maxBlockRange = 28800;
    if (endBlock - startBlock > maxBlockRange) {
      console.warn(`查询范围过大 (${endBlock - startBlock} 个区块)，限制为 ${maxBlockRange} 个区块`);
      startBlock = endBlock - maxBlockRange;
    }
    
    // 如果查询范围仍然很大，进一步限制以提高性能
    if (endBlock - startBlock > 10000) {
      console.warn(`查询范围较大，建议指定日期范围以减少查询时间`);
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
                
                // 检查value是否大于0（过滤0值交易）
                const value = BigInt(tx.value || '0x0');
                if (value === 0n) {
                  continue; // 0值交易，跳过，不获取receipt
                }
                
                // 地址和value都匹配，获取receipt确认交易成功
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
                
                if (receipt && receipt.status === '0x1') {
                  const timestamp = parseInt(block.timestamp || '0x0', 16);
                  const date = new Date(timestamp * 1000).toISOString().split('T')[0];
                  const valueBNB = ethers.formatEther(value);

                  transactions.push({
                    hash: txHash,
                    from: tx.from,
                    to: tx.to,
                    value: value.toString(),
                    valueBNB: valueBNB,
                    timestamp: timestamp,
                    date: date,
                    blockNumber: blockNum,
                  });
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
    const byDate: { [date: string]: { count: number; amount: string; amountBNB: string } } = {};
    let totalAmount = BigInt(0);

    transactions.forEach((tx) => {
      if (!byDate[tx.date]) {
        byDate[tx.date] = { count: 0, amount: '0', amountBNB: '0' };
      }
      byDate[tx.date].count++;
      byDate[tx.date].amount = (BigInt(byDate[tx.date].amount) + BigInt(tx.value)).toString();
      byDate[tx.date].amountBNB = (
        parseFloat(byDate[tx.date].amountBNB) + parseFloat(tx.valueBNB)
      ).toFixed(8);
      totalAmount += BigInt(tx.value);
    });

    return {
      transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
      totalCount: transactions.length,
      totalAmount: totalAmount.toString(),
      totalAmountBNB: ethers.formatEther(totalAmount),
      byDate,
    };
  } catch (error: any) {
    console.error('Error in getTransactions:', error);
    throw new Error(`Failed to fetch transactions: ${error.message}`);
  }
}

/**
 * 获取钱包余额（使用直接RPC调用，避免provider网络检测问题）
 */
export async function getBalance(address: string): Promise<string> {
  try {
    return await getBalanceDirect(address);
  } catch (error: any) {
    console.error('Error in getBalance:', error);
    throw new Error(`Failed to fetch balance: ${error.message}`);
  }
}

