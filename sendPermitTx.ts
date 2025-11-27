require("dotenv").config();

const {
  computeAddress,
  ethers,
  getBytes,
  hexlify,
  InterfaceAbi,
  keccak256,
  parseUnits,
  toBeHex,
  toBigInt,
  Transaction,
  TransactionReceipt,
  Wallet,
  MaxUint256,
} = require("ethers");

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

const OWNER_USER = {
  walletAddress: process.env.DFNS_WALLET_ADDRESS_OWNER_USDC,
  walletId: process.env.DFNS_WALLET_ID_OWNER_USDC,
};

const SPENDER_USER = {
  walletAddress: process.env.DFNS_WALLET_ADDRESS,
  walletId: process.env.DFNS_WALLET_ID,
};

const chainInfo = {
  rpcNode: process.env.RPC_NODE,
  chainId: process.env.CHAIN_ID,
};

async function sendPermitTx() {
  const sepoliaProvider = new ethers.JsonRpcProvider(chainInfo.rpcNode);

  const USDC_SEPOLIA_CONTRACT_ADDRESS = process.env.USDC_CONTRACT_ADDRESS;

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

  const MAX_AMOUNT = MaxUint256.toString();

  const NONCES_ABI = [
    "function nonces(address owner) view returns (uint256)",
    "function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)",
    "function transferFrom(address from, address to, uint256 amount) returns (bool)",
  ];
  const usdcContract = new ethers.Contract(
    USDC_SEPOLIA_CONTRACT_ADDRESS,
    NONCES_ABI,
    sepoliaProvider
  );

  const nonces = await usdcContract.nonces(OWNER_USER.walletAddress);

  const permitStruct = {
    kind: "Eip712",
    types: {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    },
    domain: {
      name: "USDC",
      version: "2",
      chainId: chainInfo.chainId,
      verifyingContract: USDC_SEPOLIA_CONTRACT_ADDRESS,
    },
    message: {
      owner: OWNER_USER.walletAddress,
      spender: SPENDER_USER.walletAddress,
      value: MAX_AMOUNT,
      nonce: Number(nonces),
      deadline: 2767225600,
    },
  };

  const result = await dfns.wallets.generateSignature({
    walletId: OWNER_USER.walletId,
    body: permitStruct,
  });

  const { r, s, recid } = result.signature;
  const v = recid + 27;

  const txUnsigned = await usdcContract.permit.populateTransaction(
    OWNER_USER.walletAddress,
    SPENDER_USER.walletAddress,
    MAX_AMOUNT,
    2767225600,
    v,
    r,
    s
  );

  const network = await sepoliaProvider.getNetwork();
  txUnsigned.from = SPENDER_USER.walletAddress;
  txUnsigned.chainId = network.chainId;
  const feeData = await sepoliaProvider.getFeeData();
  if (!feeData.gasPrice) {
    throw new Error("Could not get gasPrice from provider");
  }

  txUnsigned.gasPrice = feeData.gasPrice * 2n;

  txUnsigned.nonce = await sepoliaProvider.getTransactionCount(
    SPENDER_USER.walletAddress
  );
  txUnsigned.gasLimit = (await sepoliaProvider.estimateGas(txUnsigned)) * 2n;

  const dfnsEvmWallet = await DfnsWallet.init({
    walletId: SPENDER_USER.walletId,
    dfnsClient: dfns,
  });
  const rawSignedTxHex = await dfnsEvmWallet.signTransaction(txUnsigned);

  const txResponse = await sepoliaProvider.broadcastTransaction(rawSignedTxHex);
  await txResponse.wait();
  console.log("Permit hash:");
  console.log(txResponse.hash);

  const value = ethers.parseUnits("1", 6).toString();
  const txUnsignedTransferFrom =
    await usdcContract.transferFrom.populateTransaction(
      OWNER_USER.walletAddress,
      SPENDER_USER.walletAddress,
      value
    );

  txUnsignedTransferFrom.from = SPENDER_USER.walletAddress;
  txUnsignedTransferFrom.chainId = network.chainId;
  const feeDataNew = await sepoliaProvider.getFeeData();
  if (!feeDataNew.gasPrice) {
    throw new Error("Could not get gasPrice from provider");
  }

  txUnsignedTransferFrom.gasPrice = feeDataNew.gasPrice;
  txUnsignedTransferFrom.nonce = await sepoliaProvider.getTransactionCount(
    SPENDER_USER.walletAddress
  );
  txUnsignedTransferFrom.gasLimit = await sepoliaProvider.estimateGas(
    txUnsignedTransferFrom
  );

  const rawSignedTxHexTransferFrom = await dfnsEvmWallet.signTransaction(
    txUnsignedTransferFrom
  );

  const txResponseTransferFrom = await sepoliaProvider.broadcastTransaction(
    rawSignedTxHexTransferFrom
  );
  await txResponseTransferFrom.wait();
  console.log("Transfer From hash:");
  console.log(txResponseTransferFrom.hash);
}

sendPermitTx();
