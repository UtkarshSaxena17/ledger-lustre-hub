import { useLocationTracker } from '@/hooks/useLocationTracker';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { MapPin, Navigation, Crosshair, Clock, Copy, Loader2, Shield } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

interface LocationRecord {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export default function LocationPanel() {
  const {
    locations,
    currentLocation,
    permissionGranted,
    isLoading,
    captureLocation,
    requestPermission,
  } = useLocationTracker();
  const { toast } = useToast();

  const handleCopy = async (loc: LocationRecord) => {
    try {
      await navigator.clipboard.writeText(`${loc.latitude.toFixed(6)},${loc.longitude.toFixed(6)}`);
      toast({
        title: 'Copied to clipboard',
        description: `${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)}`,
      });
    } catch {
      toast({
        title: 'Failed to copy',
        description: 'Could not access clipboard',
        variant: 'destructive',
      });
    }
  };

  if (!permissionGranted) {
    return (
      <div className="space-y-3 pt-2">
        <Card className="shadow-card animate-slide-up">
          <CardContent className="flex flex-col items-center text-center p-6 space-y-4">
            <div className="flex items-center justify-center w-16 h-16 rounded-2xl gradient-primary shadow-lg">
              <MapPin className="h-8 w-8 text-primary-foreground" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">Location Access Required</h3>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
                Enable location to tag your transactions with geographic data for better expense insights.
              </p>
            </div>
            <Button
              className="w-full gradient-primary text-primary-foreground hover:brightness-110 shadow-md"
              onClick={requestPermission}
            >
              <Navigation className="h-4 w-4 mr-2" />
              Enable Location
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Location Panel
  return (
    <div className="space-y-3 pt-2">
      {/* Current Location Card */}
      <Card className="shadow-card animate-fade-in">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Navigation className="h-4 w-4 text-primary" />
              Current Location
            </CardTitle>
            {currentLocation && (
              <Badge variant="outline" className="text-[10px] h-5 font-medium text-muted-foreground">
                ±{Math.round(currentLocation.accuracy)}m
              </Badge>
            )}
          </div>
          <CardDescription>Your last known position</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {currentLocation ? (
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                    Lat
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums">
                    {currentLocation.latitude.toFixed(6)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                    Lng
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums">
                    {currentLocation.longitude.toFixed(6)}
                  </span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => handleCopy(currentLocation)}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-4 space-y-1.5">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-muted/50">
                <MapPin className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">No location captured yet</p>
            </div>
          )}

          <Button
            className="w-full gradient-primary text-primary-foreground hover:brightness-110 shadow-md"
            disabled={isLoading}
            onClick={captureLocation}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4 mr-2" />
            )}
            {isLoading ? 'Capturing…' : 'Capture Location'}
          </Button>
        </CardContent>
      </Card>

      {/* Location History */}
      <Card className="shadow-card animate-fade-in">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Recent Check-ins
            </CardTitle>
            <Badge variant="outline" className="text-[10px] h-5 font-medium text-muted-foreground">
              {locations.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {locations.length === 0 ? (
            <div className="flex flex-col items-center text-center py-6 space-y-1.5">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-muted/50">
                <Clock className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">No check-ins recorded</p>
            </div>
          ) : (
            <div className="space-y-2">
              {locations.map((loc, index) => (
                <div
                  key={`${loc.timestamp}-${index}`}
                  className="flex items-center justify-between p-2.5 bg-muted/50 rounded-lg animate-fade-in"
                  style={{ animationDelay: `${index * 40}ms` }}
                >
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3 w-3 text-primary flex-shrink-0" />
                      <span className="font-mono text-xs tabular-nums truncate">
                        {loc.latitude.toFixed(6)}, {loc.longitude.toFixed(6)}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground pl-5">
                      {format(new Date(loc.timestamp), 'MMM d, h:mm a')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 flex-shrink-0"
                    onClick={() => handleCopy(loc)}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
