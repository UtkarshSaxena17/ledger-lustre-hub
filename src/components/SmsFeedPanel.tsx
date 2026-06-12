import { useState } from 'react';
import { useSmsTracker } from '@/hooks/useSmsTracker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { MessageSquare, Shield, ChevronDown, ChevronUp, IndianRupee, ArrowDownLeft, ArrowUpRight, Smartphone, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

interface CapturedSms {
  sender: string;
  body: string;
  timestamp: number;
  direction?: 'incoming' | 'outgoing' | 'other';
  parsedAmount?: number;
  parsedType?: 'debit' | 'credit' | 'unknown';
}

const SMS_COLLAPSE_THRESHOLD = 80;

function SmsCard({ sms, index }: { sms: CapturedSms; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = sms.body.length > SMS_COLLAPSE_THRESHOLD;
  const displayBody = expanded || !isLong ? sms.body : `${sms.body.slice(0, SMS_COLLAPSE_THRESHOLD)}…`;

  return (
    <Card
      className="shadow-card animate-fade-in overflow-hidden"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <CardContent className="p-3 space-y-2">
        {/* Top row: sender + direction chip + timestamp */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs bg-muted px-2 py-0.5 rounded-full font-medium truncate max-w-[55%]">
              {sms.sender}
            </span>
            {sms.direction === 'outgoing' ? (
              <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[hsl(var(--expense)/0.12)] text-expense whitespace-nowrap">
                <ArrowUpRight className="h-2.5 w-2.5" /> Sent
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[hsl(var(--income)/0.12)] text-income whitespace-nowrap">
                <ArrowDownLeft className="h-2.5 w-2.5" /> Received
              </span>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
            {format(new Date(sms.timestamp), 'MMM d, h:mm a')}
          </span>
        </div>

        {/* SMS Body */}
        <div className="relative">
          <p className="text-xs text-foreground/80 leading-relaxed break-words">
            {displayBody}
          </p>
          {isLong && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="inline-flex items-center gap-0.5 text-[10px] text-primary font-medium mt-1 hover:underline"
            >
              {expanded ? (
                <>
                  Show less <ChevronUp className="h-3 w-3" />
                </>
              ) : (
                <>
                  Show more <ChevronDown className="h-3 w-3" />
                </>
              )}
            </button>
          )}
        </div>

        {/* Bottom row: parsed amount + type */}
        {(sms.parsedAmount != null || sms.parsedType) && (
          <div className="flex items-center gap-2 pt-0.5">
            {sms.parsedAmount != null && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full',
                  sms.parsedType === 'credit'
                    ? 'bg-[hsl(var(--income)/0.1)] text-income'
                    : 'bg-[hsl(var(--expense)/0.1)] text-expense'
                )}
              >
                {sms.parsedType === 'credit' ? (
                  <ArrowDownLeft className="h-3 w-3" />
                ) : (
                  <ArrowUpRight className="h-3 w-3" />
                )}
                {sms.parsedType === 'credit' ? '+' : '-'}₹
                {sms.parsedAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            )}
            {sms.parsedType && sms.parsedType !== 'unknown' && (
              <Badge
                variant="outline"
                className={cn(
                  'text-[10px] h-5 capitalize',
                  sms.parsedType === 'credit'
                    ? 'border-[hsl(var(--income)/0.3)] text-income'
                    : 'border-[hsl(var(--expense)/0.3)] text-expense'
                )}
              >
                {sms.parsedType}
              </Badge>
            )}
            {sms.parsedType === 'unknown' && (
              <Badge variant="outline" className="text-[10px] h-5 text-muted-foreground">
                Unknown
              </Badge>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function SmsFeedPanel() {
  const { messages, isListening, permissionGranted, isLoadingInbox, requestPermission } = useSmsTracker();

  // Permission Gate
  if (!permissionGranted) {
    return (
      <div className="space-y-3 pt-2 animate-slide-up">
        <Card className="shadow-card">
          <CardContent className="flex flex-col items-center text-center p-6 space-y-4">
            <div className="flex items-center justify-center w-16 h-16 rounded-2xl gradient-primary shadow-lg">
              <Shield className="h-8 w-8 text-primary-foreground" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">SMS Access Required</h3>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
                Grant SMS permission to automatically detect and track your financial transactions from bank alerts.
              </p>
            </div>
            <Button
              className="w-full gradient-primary text-primary-foreground hover:brightness-110 shadow-md"
              onClick={requestPermission}
            >
              <Smartphone className="h-4 w-4 mr-2" />
              Grant SMS Permission
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // SMS Feed
  return (
    <div className="space-y-3 pt-2">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          <h2 className="text-lg font-semibold">SMS Transaction Feed</h2>
        </div>
        <Badge
          variant="outline"
          className={cn(
            'text-[10px] h-5 gap-1.5 font-medium',
            isListening
              ? 'border-[hsl(var(--income)/0.4)] text-income'
              : 'text-muted-foreground'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              isListening ? 'bg-income animate-pulse' : 'bg-muted-foreground'
            )}
          />
          {isListening ? 'Live' : 'Paused'}
        </Badge>
      </div>

      {/* Loading / Scanning Inbox State */}
      {isLoadingInbox && messages.length === 0 && (
        <Card className="shadow-card animate-fade-in">
          <CardContent className="flex flex-col items-center text-center py-10 px-6 space-y-3">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10">
              <Loader2 className="h-6 w-6 text-primary animate-spin" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Scanning your SMS inbox…</p>
              <p className="text-xs text-muted-foreground">
                Reading financial bank alerts from your messages
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {messages.length === 0 && !isLoadingInbox && (
        <Card className="shadow-card animate-fade-in">
          <CardContent className="flex flex-col items-center text-center py-10 px-6 space-y-3">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-muted/50">
              <MessageSquare className="h-6 w-6 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">No financial SMS found</p>
              <p className="text-xs text-muted-foreground">
                New bank alerts will appear here automatically
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Messages List */}
      {messages.length > 0 && (
        <div className="space-y-2">
          {messages.map((sms, index) => (
            <SmsCard key={`${sms.sender}-${sms.timestamp}`} sms={sms} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}
