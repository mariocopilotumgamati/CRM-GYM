import {test} from "node:test";
import assert from "node:assert/strict";
import {whatsappNumber,whatsappLink} from "../src/lib/whatsapp";
test("WhatsApp normalizes Guatemala numbers and encodes draft text without sending",()=>{
 assert.equal(whatsappNumber("5555-1234"),"50255551234");assert.equal(whatsappNumber("+1 (202) 555-0123"),"12025550123");
 for(const bad of ["","000000000","javascript:alert(1)","123","50255551234?x=1"])assert.throws(()=>whatsappNumber(bad));
 const link=new URL(whatsappLink("55551234","Hola Ana & José\n¿Renovamos?"));assert.equal(link.hostname,"wa.me");assert.equal(link.searchParams.get("text"),"Hola Ana & José\n¿Renovamos?");
});
