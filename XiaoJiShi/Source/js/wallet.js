// One wallet for the street. Each stall stores its unfinished purchase alongside
// the balance so a reload cannot charge again or replenish used rings.
(function (root) {
  'use strict';
  const KEY = 'streetFair.save.v1';
  const START = 100;
  class Wallet {
    constructor(storage) {
      this.storage = storage;
      this.balance = START;
      this.stalls = {};
      this.reload();
    }
    reload() {
      try {
        const data = JSON.parse(this.storage.getItem(KEY));
        if (Number.isSafeInteger(data?.coins) && data.coins>=0) {
          this.balance = data.coins;
          this.stalls = data.stalls || {};
          return true;
        }
      } catch { /* In private browsing the current session still works. */ }
      return false;
    }
    persist() {
      try {
        this.storage.setItem(KEY,JSON.stringify({coins:this.balance,stalls:this.stalls}));
      } catch { /* Storage can also be unavailable for local files. */ }
    }
    save(stall, state) {
      this.stalls[stall] = state;
      this.persist();
    }
    credit(amount) {
      if (!Number.isSafeInteger(amount) || amount<=0) return false;
      this.balance+=amount;
      this.persist();
      return true;
    }
    setBalance(amount) {
      if (!Number.isSafeInteger(amount) || amount<0) return false;
      this.balance=amount;
      this.persist();
      return true;
    }
    buy(stall, price, state) {
      if (this.stalls[stall]) return false;
      return this.debit(stall,price,state);
    }
    refill(stall, price, state) {
      if (!this.stalls[stall]) return false;
      return this.debit(stall,price,state);
    }
    debit(stall, price, state) {
      if (!Number.isSafeInteger(price) || price<=0 || this.balance<price) return false;
      this.balance-=price;
      this.save(stall,state);
      return true;
    }
    award(stall, value, state) {
      if (!Number.isSafeInteger(value) || value<0 || !this.stalls[stall]) return false;
      this.balance+=value;
      this.save(stall,state);
      return true;
    }
  }
  const api={Wallet,KEY,START};
  if (typeof module!=='undefined') module.exports=api;
  else root.StreetFair=api;
})(globalThis);
