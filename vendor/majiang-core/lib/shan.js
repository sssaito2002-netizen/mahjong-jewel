/*
 *  Majiang.Shan
 */
"use strict";

const Majiang = { Shoupai: require('./shoupai') };

module.exports = class Shan {

    static zhenbaopai(p) {
        if (! Majiang.Shoupai.valid_pai(p)) throw new Error(p);
        let s = p[0], n = + p[1] || 5;
        return s == 'z' ? (n < 5  ? s + (n % 4 + 1) : s + ((n - 4) % 3 + 5))
                        : s + (n % 9 + 1);
    }

    constructor(rule) {

        this._rule = rule;
        let hongpai = rule['赤牌'];

        let pai = [];
        if(rule.gemTiles) {
            for(const s of ['m','p','s','z'])for(let n=1;n<=(s==='z'?7:9);n++)for(let i=0;i<4;i++)pai.push(s+n);
            for(const [token,g] of Object.entries(rule.gemTiles)) {
                const i=pai.indexOf(g.base);if(i<0)throw Error('Invalid Jewel wall');pai[i]=token;
            }
        } else {
            for (let s of ['m','p','s','z']) for(let n=1;n<=(s==='z'?7:9);n++)for(let i=0;i<4;i++)pai.push(n===5&&i<(hongpai[s]||0)?s+0:s+n);
        }

        this._pai = [];
        while (pai.length) {
            this._pai.push(pai.splice(Math.random()*pai.length, 1)[0]);
        }

        this._noDeadWall=rule.customFour?.noDeadWall===true;this._reserve=this._noDeadWall?0:14;this.flowers=[[],[],[],[]];this._seat=0;
        // Add flowers only on the playable wall side and keep a normal tile
        // at its very end, so extracting a flower always has a replacement.
        for(let n=1;n<=4;n++)for(let i=0;i<(rule.customFour?.flowerCopies||0);i++){const low=this._reserve+1,index=low+Math.floor(Math.random()*(this._pai.length-low+1));this._pai.splice(index,0,'f'+n);}
        this._baopai     = this._noDeadWall?[]:[this._pai[4]];
        this._fubaopai   = !this._noDeadWall&&rule['裏ドラあり'] ? [this._pai[9]] : null;
        this._weikaigang = false;
        this._closed     = false;
    }

    setSeat(seat){this._seat=seat;}
    zimo() {
        if (this._closed)     throw new Error(this);
        if (this.paishu == 0) throw new Error(this);
        if (this._weikaigang) throw new Error(this);
        let tile=this._pai.pop();while(tile?.[0]==='f'){this.flowers[this._seat].push(tile);tile=this._pai.pop();}return tile;
    }

    gangzimo() {
        if (this._closed)             throw new Error(this);
        if (this.paishu == 0)         throw new Error(this);
        if (this._weikaigang)         throw new Error(this);
        if(this._noDeadWall)return this.zimo();
        if (this._baopai.length == 5) throw new Error(this);
        this._weikaigang = this._rule['カンドラあり'];
        if (! this._weikaigang) this._baopai.push('');
        const tile=this._pai.shift();
        while(this._pai[this._reserve-1]?.[0]==='f'){const flower=this._pai.splice(this._reserve-1,1)[0];this._pai.push(flower);}
        return tile;
    }

    kaigang() {
        if (this._closed)                 throw new Error(this);
        if (! this._weikaigang)           throw new Error(this);
        this._baopai.push(this._pai[4]);
        if (this._fubaopai && this._rule['カン裏あり'])
            this._fubaopai.push(this._pai[9]);
        this._weikaigang = false;
        return this;
    }

    close() { this._closed = true; return this }

    get paishu() { return this._pai.slice(this._reserve).filter(t=>t[0]!=='f').length }

    get baopai() { return this._baopai.filter(x=>x) }

    get fubaopai() {
        return ! this._closed ? null
             : this._fubaopai ? this._fubaopai.concat()
             :                  null;
    }
}


