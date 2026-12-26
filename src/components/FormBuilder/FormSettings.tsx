import { getAllStates } from "@/lib/nigeriaAdminData";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Settings, Shield, Wifi, Save, MapPin, Lock, Users, Info, Clock, Brain, Boxes, ClipboardCheck } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface FormSettingsProps {
  formName: string;
  formDescription: string;
  settings: {
    allowAnonymous: boolean;
    requireLocation: boolean;
    offlineEnabled: boolean;
    autoSave: boolean;
    enforceGeofence?: boolean | undefined;
    autoSaveInterval?: number | undefined;
    conversationalVoice?: boolean | undefined;
    coverageEvaluation?: boolean | undefined;
    householdSurvey?: boolean | undefined;
    householdSampleSize?: number | undefined;
    campaignType?: string | undefined;
    isMdaChecklist?: boolean | undefined;
    mdaStateScope?: string[] | undefined;
    /** Per-form GPS accuracy warning threshold in metres. Submissions are
     *  NEVER blocked — values worse than this only trigger a visual warning. */
    gpsAccuracyWarningM?: number | undefined;
  };
  onFormNameChange: (name: string) => void;
  onFormDescriptionChange: (description: string) => void;
  onSettingsChange: (settings: {
    allowAnonymous: boolean;
    requireLocation: boolean;
    offlineEnabled: boolean;
    autoSave: boolean;
    enforceGeofence?: boolean | undefined;
    autoSaveInterval?: number | undefined;
    conversationalVoice?: boolean | undefined;
    coverageEvaluation?: boolean | undefined;
    householdSurvey?: boolean | undefined;
    householdSampleSize?: number | undefined;
    campaignType?: string | undefined;
    isMdaChecklist?: boolean | undefined;
    mdaStateScope?: string[] | undefined;
    gpsAccuracyWarningM?: number | undefined;
  }) => void;
}

const FormSettings = ({
  formName,
  formDescription,
  settings,
  onFormNameChange,
  onFormDescriptionChange,
  onSettingsChange,
}: FormSettingsProps) => {
  const updateSetting = (key: keyof typeof settings, value: boolean | number | string | string[]) => {
    onSettingsChange({ ...settings, [key]: value });
  };

  return (
    <TooltipProvider>
      <div className="space-y-6 p-6">
        {/* Form Details */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" />
              Form Details
            </CardTitle>
            <CardDescription>
              Basic information about your form
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="form-name">Form Name *</Label>
              <Input
                id="form-name"
                value={formName}
                onChange={(e) => onFormNameChange(e.target.value)}
                placeholder="Enter form name"
                className={!formName.trim() ? "border-destructive" : ""}
              />
              {!formName.trim() && (
                <p className="text-xs text-destructive">Form name is required</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="form-description">Description</Label>
              <Textarea
                id="form-description"
                value={formDescription}
                onChange={(e) => onFormDescriptionChange(e.target.value)}
                placeholder="Describe the purpose of this form"
                rows={3}
              />
              <p className="text-xs text-muted-foreground">
                This description will be shown to users when they fill the form
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Access & Security */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Access & Security
            </CardTitle>
            <CardDescription>
              Control who can submit and what data is collected
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <Users className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="allow-anonymous">Allow Anonymous Submissions</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>When enabled, users can submit forms without logging in. 
                        User identity won't be tracked for these submissions.</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Users can submit without logging in
                  </p>
                  {settings.allowAnonymous && (
                    <Badge variant="outline" className="mt-2 text-yellow-600 border-yellow-300 bg-yellow-50">
                      User tracking disabled
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="allow-anonymous"
                checked={settings.allowAnonymous}
                onCheckedChange={(value) => updateSetting("allowAnonymous", value)}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="require-location">Require GPS Location</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>Device GPS coordinates will be captured with each submission. 
                        Users must allow location access to submit the form.</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Capture device location with each submission
                  </p>
                  {settings.requireLocation && (
                    <Badge variant="outline" className="mt-2 text-green-600 border-green-300 bg-green-50">
                      Location tracking enabled
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="require-location"
                checked={settings.requireLocation}
                onCheckedChange={(value) => updateSetting("requireLocation", value)}
              />
            </div>

            {/* GPS accuracy warning threshold — WARNING ONLY, never blocks submission */}
            {settings.requireLocation && (
              <div className="rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 mt-0.5 text-muted-foreground" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="gps-accuracy-warning">GPS Accuracy Warning Threshold</Label>
                      <Tooltip>
                        <TooltipTrigger>
                          <Info className="h-3.5 w-3.5 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p>When the captured GPS accuracy is worse than this value
                          (in metres), the form filler shows an amber warning. Submission
                          is still allowed — this is purely advisory. Default: 30m.</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Show a warning when accuracy is worse than this many metres.
                      Submission is never blocked.
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <Input
                        id="gps-accuracy-warning"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={1000}
                        step={1}
                        value={settings.gpsAccuracyWarningM ?? 30}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          updateSetting(
                            "gpsAccuracyWarningM",
                            Number.isFinite(n) && n > 0 ? Math.min(1000, Math.round(n)) : 30,
                          );
                        }}
                        className="h-8 w-24"
                      />
                      <span className="text-xs text-muted-foreground">metres</span>
                      <Badge variant="outline" className="ml-2 text-amber-700 border-amber-300 bg-amber-50">
                        Warning only
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            )}


            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="enforce-geofence">Enforce Geofence Restrictions</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>When enabled with a defined geofence, submissions outside 
                        the boundary will be blocked. Configure geofence in the Geofencing tab.</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Block submissions outside geofence boundaries
                  </p>
                  {settings.enforceGeofence && (
                    <Badge variant="outline" className="mt-2 text-red-600 border-red-300 bg-red-50">
                      Strict boundary enforcement
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="enforce-geofence"
                checked={settings.enforceGeofence ?? false}
                onCheckedChange={(value) => updateSetting("enforceGeofence", value)}
              />
            </div>

            {settings.enforceGeofence && (
              <Alert>
                <Shield className="h-4 w-4" />
                <AlertDescription>
                  Users outside the defined geofence area will not be able to submit this form.
                  Make sure to configure your geofence boundaries in the Geofencing tab.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Offline & Sync */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wifi className="h-5 w-5 text-primary" />
              Offline & Sync
            </CardTitle>
            <CardDescription>
              Configure offline data collection behavior
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <Wifi className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="offline-enabled">Enable Offline Mode</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>Allow data collectors to fill and save forms without internet. 
                        Forms will be stored locally and synced automatically when connection is restored.</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Allow data collection without internet
                  </p>
                  {settings.offlineEnabled && (
                    <Badge variant="outline" className="mt-2 text-blue-600 border-blue-300 bg-blue-50">
                      Offline-capable
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="offline-enabled"
                checked={settings.offlineEnabled}
                onCheckedChange={(value) => updateSetting("offlineEnabled", value)}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <Save className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="auto-save">Auto-Save Drafts</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>Automatically save form progress as users fill it. 
                        Prevents data loss if the app closes unexpectedly.</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Automatically save form progress
                  </p>
                  {settings.autoSave && (
                    <Badge variant="outline" className="mt-2 text-green-600 border-green-300 bg-green-50">
                      Auto-save active
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="auto-save"
                checked={settings.autoSave}
                onCheckedChange={(value) => updateSetting("autoSave", value)}
              />
            </div>

            {settings.autoSave && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/30">
                <div className="flex items-start gap-3">
                  <Clock className="h-5 w-5 mt-0.5 text-muted-foreground" />
                  <div>
                    <Label htmlFor="auto-save-interval">Auto-Save Interval (seconds)</Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      How often to save draft progress
                    </p>
                  </div>
                </div>
                <Input
                  id="auto-save-interval"
                  type="number"
                  min={5}
                  max={300}
                  value={settings.autoSaveInterval ?? 30}
                  onChange={(e) => updateSetting("autoSaveInterval", parseInt(e.target.value) || 30)}
                  className="w-20"
                />
              </div>
            )}

            {settings.offlineEnabled && (
              <Alert>
                <Wifi className="h-4 w-4" />
                <AlertDescription>
                  Forms submitted offline will be stored in the device's local storage and 
                  automatically synced when internet connectivity is restored.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Conversational Voice (in-app SLM) */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              Conversational Voice (AI)
            </CardTitle>
            <CardDescription>
              Let enumerators answer many questions in one spoken sentence using an in-app
              language model. Runs entirely on the device.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <Brain className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="conversational-voice">Enable Conversational Voice Mode</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>
                          When enabled, users who turn on Text-to-Speech for this form will be
                          offered a "Speak naturally" mode powered by an in-app small language
                          model (Phi-3-mini, ~2GB one-time download). They can describe many
                          fields in one sentence instead of answering one at a time.
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Requires WebGPU. Falls back to standard one-question-at-a-time voice
                          mode on unsupported devices.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Allow full-sentence voice answers using on-device AI
                  </p>
                  {settings.conversationalVoice && (
                    <Badge variant="outline" className="mt-2 text-purple-600 border-purple-300 bg-purple-50">
                      In-app AI enabled
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="conversational-voice"
                checked={settings.conversationalVoice ?? false}
                onCheckedChange={(value) => updateSetting("conversationalVoice", value)}
              />
            </div>

            {settings.conversationalVoice && (
              <Alert>
                <Brain className="h-4 w-4" />
                <AlertDescription>
                  Users will see a one-time prompt asking them to download the on-device model
                  (~2GB) the first time they enable Text-to-Speech on this form. The download
                  is cached locally; subsequent sessions load instantly.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* MDA Supervisory Checklist */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              MDA Supervisory Checklist
            </CardTitle>
            <CardDescription>
              Mark this form as a Mass Drug Administration (MDA) supervisory checklist.
              Submissions will power the National MDA Supervisory Visit Map of Nigeria
              using the GPS captured on each visit.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <ClipboardCheck className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <Label htmlFor="mda-checklist">Enable MDA Checklist analytics</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Adds a Nigeria supervisory-visit choropleth + KPI bar to this form's
                    Analytics tab (States Visited, LGAs Covered, Supervisors Deployed,
                    Reporting Status), driven by submission GPS.
                  </p>
                  {settings.isMdaChecklist && (
                    <Badge variant="outline" className="mt-2 text-emerald-700 border-emerald-300 bg-emerald-50">
                      MDA map enabled
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="mda-checklist"
                checked={settings.isMdaChecklist ?? false}
                onCheckedChange={(value) => updateSetting("isMdaChecklist", value)}
              />
            </div>

            {settings.isMdaChecklist && (
              <div className="mt-4 space-y-3 rounded-lg border border-border p-3">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 mt-0.5 text-muted-foreground" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Label>Restrict location fields to states</Label>
                      <Tooltip>
                        <TooltipTrigger>
                          <Info className="h-3.5 w-3.5 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p>
                            Limit the checklist's microplan-driven location cascade to one or
                            more states. Leave all unselected to allow every state the user
                            has access to. This scopes both the microplan picker and the
                            off-microplan State list.
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {(settings.mdaStateScope?.length ?? 0) > 0
                        ? `Restricted to ${settings.mdaStateScope!.length} state(s)`
                        : "All states (no restriction)"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {getAllStates().map((st) => {
                    const selected = (settings.mdaStateScope ?? []).includes(st);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          const current = settings.mdaStateScope ?? [];
                          const next = selected
                            ? current.filter((s) => s !== st)
                            : [...current, st];
                          updateSetting("mdaStateScope", next);
                        }}
                        className={
                          selected
                            ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground transition-colors"
                            : "rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                        }
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                {(settings.mdaStateScope?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => updateSetting("mdaStateScope", [])}
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                  >
                    Clear selection (allow all states)
                  </button>
                )}
              </div>
            )}
          </CardContent>
        </Card>


        {/* Repeat Household Coverage Survey (replaces the old 3D flow) */}
        <Card className="border-0 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              Repeat Household Coverage Survey
            </CardTitle>
            <CardDescription>
              When this MDA supervisory checklist is submitted, the field user is guided into a
              repeatable, household-by-household coverage &amp; quality survey for the same community.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-start gap-3">
                <ClipboardCheck className="h-5 w-5 mt-0.5 text-muted-foreground" />
                <div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="household-survey">Enable Household Coverage Survey</Label>
                    <Tooltip>
                      <TooltipTrigger>
                        <Info className="h-3.5 w-3.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>
                          After submitting the checklist, the user samples the number of households
                          you set below, interviewing each one in turn. If they can't reach the
                          target they must give a reason before submitting.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Pops up automatically on checklist submission
                  </p>
                  {settings.householdSurvey && (
                    <Badge variant="outline" className="mt-2 text-teal-600 border-teal-300 bg-teal-50">
                      {settings.householdSampleSize ?? 10} households to sample
                    </Badge>
                  )}
                </div>
              </div>
              <Switch
                id="household-survey"
                checked={settings.householdSurvey ?? false}
                onCheckedChange={(value) =>
                  onSettingsChange({
                    ...settings,
                    householdSurvey: value,
                    householdSampleSize: settings.householdSampleSize ?? 10,
                  })
                }
              />
            </div>

            {settings.householdSurvey && (
              <div className="space-y-2">
                <Label htmlFor="household-sample">Households to sample &amp; interview</Label>
                <Input
                  id="household-sample"
                  type="number"
                  min={1}
                  max={200}
                  value={settings.householdSampleSize ?? 10}
                  onChange={(e) =>
                    updateSetting("householdSampleSize", Math.max(1, parseInt(e.target.value || "1", 10)))
                  }
                  placeholder="e.g. 10"
                  className="max-w-[160px]"
                />
                <Alert>
                  <ClipboardCheck className="h-4 w-4" />
                  <AlertDescription>
                    Field users must add households one after another until they reach this target.
                    A reason is required if the target is not met.
                  </AlertDescription>
                </Alert>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
};

export default FormSettings;
