import {legacyModulesEnabled} from "@/lib/features";
import {requireSession} from "@/lib/auth/session";
import {AccountSecurityForm} from "@/components/account-security-form";
import {PasskeyControls} from "@/components/passkey-controls";
import {getDb} from "@/lib/db";
export default async function Account(){const ctx=await requireSession();const keys=await getDb().passkey.findMany({where:{gymId:ctx.gym.id,userId:ctx.user.id},select:{id:true,name:true},orderBy:{createdAt:"desc"}});return <section className="card record-card"><h1>Seguridad de mi cuenta</h1><p>Cambiar contraseña cierra todas tus sesiones y revoca códigos anteriores. Genera y guarda códigos para recuperar tu acceso sin administrador ni correo externo.</p><AccountSecurityForm/>{legacyModulesEnabled()&&<PasskeyControls register keys={keys}/>}</section>;}
