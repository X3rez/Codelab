import { SavingsAccount } from './savings-account.js';
import { InsufficientFundsError } from './account.js';

const account = new SavingsAccount('Ada', { rate: 0.05 });

account.deposit(200).deposit(50).addInterest();
console.log(`${account}`);
console.log(account instanceof SavingsAccount, account.balance);

try {
  account.withdraw(1000);
} catch (error) {
  if (!(error instanceof InsufficientFundsError)) throw error;
  console.warn(`${error.message} (missing ${error.missing})`);
}
