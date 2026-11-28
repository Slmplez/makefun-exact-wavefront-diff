import assert from 'node:assert/strict';
import {run} from './solve.js';
assert.equal(run({old:'',new:''}),'makefun-diff/1 old=0 new=0 hunks=0 deleted=0 inserted=0\n');
assert.equal(run({old:'a',new:'a\n'}),'makefun-diff/1 old=1 new=1 hunks=1 deleted=1 inserted=1\n@ 1 1 1 1\n-a\n%\n+a\n');
assert.equal(run({old:'a\r\n',new:'a\n'}),'makefun-diff/1 old=1 new=1 hunks=1 deleted=1 inserted=1\n@ 1 1 1 1\n-a\r\n+a\n');
assert.equal(run({old:'a\nb\n',new:'a\nc\n'}),'makefun-diff/1 old=2 new=2 hunks=1 deleted=1 inserted=1\n@ 1 2 1 2\n=a\n-b\n+c\n');
console.log('Smoke tests passed');
