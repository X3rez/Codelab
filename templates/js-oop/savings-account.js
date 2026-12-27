import { Account } from './account.js';

export class SavingsAccount extends Account {
  constructor(owner, { rate }) {
    super(owner);
    this.rate = rate;
  }

  addInterest() {
    return this.deposit(this.balance * this.rate);
  }

  toString() {
    return `${super.toString()} (${this.rate * 100}% interest)`;
  }
}
