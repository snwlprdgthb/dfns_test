require("dotenv").config();

const { ethers, parseUnits, computeAddress } = require("ethers");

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

async function sendNative() {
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

  const wallet = await dfns.wallets.createWallet({
    body: {
      network: "EthereumSepolia",
      delayDelegation: false,
    },
  });
  const { id, signingKey } = wallet;
  let { publicKey } = signingKey;

  console.log(id);

  if (!publicKey.startsWith("0x")) {
    publicKey = "0x" + publicKey;
  }
  const address = computeAddress(publicKey);

  console.log(address);
}

sendNative();
