import { Mail, MessageCircle, Clock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL, SUPPORT_MAILTO, SUPPORT_WHATSAPP_URL, SUPPORT_HOURS } from "@/data/contact";

const SupportDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md rounded-2xl bg-white">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">Como podemos ajudar?</DialogTitle>
        <DialogDescription>
          Olá! Que bom ter você por aqui. Fale com a equipe ComaFacil pelo canal que preferir.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <Button asChild className="w-full h-12 justify-start gap-3">
          <a href={SUPPORT_MAILTO}>
            <Mail size={18} /> <span className="truncate">{SUPPORT_EMAIL}</span>
          </a>
        </Button>
        {SUPPORT_WHATSAPP_URL ? (
          <Button asChild variant="outline" className="w-full h-12 justify-start gap-3">
            <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={18} className="text-primary" /> WhatsApp
            </a>
          </Button>
        ) : (
          <Button variant="outline" disabled className="w-full h-12 justify-start gap-3">
            <MessageCircle size={18} /> WhatsApp em breve
          </Button>
        )}
        <div className="flex items-start gap-3 rounded-xl bg-secondary p-3 text-sm text-muted-foreground">
          <Clock size={18} className="text-primary shrink-0 mt-0.5" />
          <span>{SUPPORT_HOURS}</span>
        </div>
      </div>
    </DialogContent>
  </Dialog>
);

export default SupportDialog;
