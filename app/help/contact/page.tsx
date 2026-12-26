import Guide from "@/components/Guide";
import ContactForm from "./ContactForm";
export const metadata={title:"Contact support | ShadowFox Card Vault"};
export default function Contact(){
 return <Guide title="Contact support" intro="Ask for help or make a privacy request, even if you can’t sign in. A Vault administrator can reply by email."><ContactForm/></Guide>;
}
