require("dotenv").config();

const { ethers, parseUnits } = require("ethers");

const { DfnsApiClient } = require("@dfns/sdk");
const { AsymmetricKeySigner } = require("@dfns/sdk-keysigner");
const { DfnsWallet } = require("@dfns/lib-ethersjs6");

const config = {
  dfnsCredId: process.env.DFNS_CRED_ID,
  dfnsPrivateKey: process.env.DFNS_PRIVATE_KEY,
  dfnsApiUrl: process.env.DFNS_API_URL,
  appId: process.env.DFNS_APP_ID,
  dfnsAuthToken: process.env.DFNS_AUTH_TOKEN,
};

const merchantUser = {
  externalWalletAddress: process.env.DFNS_WALLET_ADDRESS,
  walletId: process.env.DFNS_WALLET_ID,
};

const chainInfo = {
  rpcNode: process.env.RPC_NODE,
  chainId: process.env.CHAIN_ID,
};

const RecipientAddress = process.env.DFNS_WALLET_ADDRESS_OWNER_USDC;

async function sendNative() {
  const provider = new ethers.JsonRpcProvider(chainInfo.rpcNode);

  const keySigner = new AsymmetricKeySigner({
    credId: config.dfnsCredId,
    privateKey: config.dfnsPrivateKey,
  });

  const dfns = new DfnsApiClient({
    baseUrl: config.dfnsApiUrl,
    appId: config.appId,
    authToken: config.dfnsAuthToken,
    signer: keySigner,
  });

  const dfnsEvmWallet = await DfnsWallet.init({
    walletId: merchantUser.walletId,
    dfnsClient: dfns,
  });

  const feeData = await provider.getFeeData();
  if (!feeData.gasPrice) {
    throw new Error("Could not get gasPrice from provider");
  }

  const nonce = await provider.getTransactionCount(
    merchantUser.externalWalletAddress
  );

  const txUnsignedDeposit = {
    to: RecipientAddress,
    value: parseUnits("0.001", 18),
    gasLimit: BigInt(10_000_000),
    gasPrice: feeData.gasPrice,
    nonce: nonce,
    chainId: chainInfo.chainId,
  };

  const rawSignedTxHex = await dfnsEvmWallet.signTransaction(txUnsignedDeposit);
  const txResponse = await provider.broadcastTransaction(rawSignedTxHex);
  await txResponse.wait();
  console.log(txResponse.hash);
}

sendNative();
