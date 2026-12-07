#!/usr/bin/env ruby
# Edits ios/App/App.xcodeproj from any OS (the xcodeproj gem is plain Ruby: `gem install xcodeproj`). Safe to re-run.
# Reads the bundle id from src/lib/ios-app.ts (the one place), wires the entitlements and privacy manifest, and is where a
# widget extension or another capability is added later (see docs/native-app-plan.md "Adding targets without a Mac").
require "xcodeproj"

root = File.expand_path("../..", __dir__)
ids = File.read(File.join(root, "src/lib/ios-app.ts"))
bundle = ids[/IOS_BUNDLE_ID\s*=\s*"([^"]+)"/, 1] or abort "IOS_BUNDLE_ID not found"
team = ids[/IOS_TEAM_ID\s*=\s*"([A-Z0-9]{10})"/, 1] or abort "IOS_TEAM_ID not found"
group_id = "group.#{bundle}" # IOS_APP_GROUP
widget_bundle = "#{bundle}.widget" # IOS_WIDGET_BUNDLE_ID

project = Xcodeproj::Project.open(File.join(root, "ios/App/App.xcodeproj"))
app = project.targets.find { |t| t.name == "App" } or abort "target App not found"
group = project.main_group["App"] or abort "group App not found"

app.build_configurations.each do |c|
  c.build_settings["PRODUCT_BUNDLE_IDENTIFIER"] = bundle
  c.build_settings["CODE_SIGN_ENTITLEMENTS"] = "App/App.entitlements"
  c.build_settings["TARGETED_DEVICE_FAMILY"] = "1" # iPhone only for now
  c.build_settings["DEVELOPMENT_TEAM"] = team
  c.build_settings["ENABLE_USER_SCRIPT_SANDBOXING"] = "NO" # CocoaPods' embed script reads Pods/ files; Xcode's script sandbox blocks it (Xcode 27)
  c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "17.4" # the sign-in sheet's https return (ASWebAuthenticationSession .https) needs 17.4
end
project.build_configurations.each { |c| c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "17.4" }

ent = group.files.find { |f| f.path == "App.entitlements" } || group.new_file("App.entitlements")
priv = group.files.find { |f| f.path == "PrivacyInfo.xcprivacy" } || group.new_file("PrivacyInfo.xcprivacy")
app.resources_build_phase.add_file_reference(priv, true) unless app.resources_build_phase.files_references.include?(priv)

%w[NativeAuthPlugin.swift NativeAccountPlugin.swift NativePushPlugin.swift NativeHealthPlugin.swift NativeWidgetPlugin.swift NativeLivePlugin.swift FrameRenderer.swift PendingOpen.swift MainViewController.swift].each do |name|
  ref = group.files.find { |f| f.path == name } || group.new_file(name)
  app.source_build_phase.add_file_reference(ref, true) unless app.source_build_phase.files_references.include?(ref)
end


# --- the home-screen widget (WidgetKit extension "SkylingsWidget") ---------------------------------------------------------------
widget = project.targets.find { |t| t.name == "SkylingsWidget" } || project.new_target(:app_extension, "SkylingsWidget", :ios, "17.4")
wgroup = project.main_group["SkylingsWidget"] || project.main_group.new_group("SkylingsWidget", "SkylingsWidget")
shared = project.main_group["Shared"] || project.main_group.new_group("Shared", "Shared")
file = lambda do |g, name|
  g.files.find { |f| f.path == name } || g.new_file(name)
end
WIDGET_FILES = %w[SkylingsWidget.swift DayLogic.swift HomeViews.swift LockViews.swift LiveActivityWidget.swift Intents.swift].freeze
SHARED_FILES = %w[WidgetShared.swift WidgetModels.swift WidgetStore.swift WidgetAPI.swift LiveShared.swift].freeze # in BOTH targets
file.call(wgroup, "Info.plist")
file.call(wgroup, "SkylingsWidget.entitlements")
widget_priv = file.call(wgroup, "PrivacyInfo.xcprivacy")
assets = wgroup.files.find { |f| f.path == "Assets.xcassets" } || wgroup.new_file("Assets.xcassets")
add_source = lambda do |target, ref|
  target.source_build_phase.add_file_reference(ref, true) unless target.source_build_phase.files_references.include?(ref)
end
WIDGET_FILES.each { |n| add_source.call(widget, file.call(wgroup, n)) }
SHARED_FILES.each do |n|
  ref = file.call(shared, n)
  add_source.call(widget, ref)
  add_source.call(app, ref)
end
widget.resources_build_phase.add_file_reference(assets, true) unless widget.resources_build_phase.files_references.include?(assets)
widget.resources_build_phase.add_file_reference(widget_priv, true) unless widget.resources_build_phase.files_references.include?(widget_priv)

app_cfg = app.build_configurations.first.build_settings
widget.build_configurations.each do |c|
  s = c.build_settings
  s["PRODUCT_BUNDLE_IDENTIFIER"] = widget_bundle
  s["PRODUCT_NAME"] = "$(TARGET_NAME)"
  s["INFOPLIST_FILE"] = "SkylingsWidget/Info.plist"
  s["GENERATE_INFOPLIST_FILE"] = "NO"
  s["CODE_SIGN_ENTITLEMENTS"] = "SkylingsWidget/SkylingsWidget.entitlements"
  s["SWIFT_VERSION"] = "5.0"
  s["TARGETED_DEVICE_FAMILY"] = "1"
  s["IPHONEOS_DEPLOYMENT_TARGET"] = "17.4"
  s["MARKETING_VERSION"] = app_cfg["MARKETING_VERSION"] || "1.0"
  s["CURRENT_PROJECT_VERSION"] = app_cfg["CURRENT_PROJECT_VERSION"] || "1"
  s["SKIP_INSTALL"] = "YES"
  s["ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME"] = "AccentColor"
  s["LD_RUNPATH_SEARCH_PATHS"] = ["$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks"]
  s["CODE_SIGN_STYLE"] = "Automatic"
  s["DEVELOPMENT_TEAM"] = team
end

# the app carries the widget inside it
app.add_dependency(widget) unless app.dependencies.any? { |d| d.target == widget }
embed = app.copy_files_build_phases.find { |p| p.name == "Embed Foundation Extensions" }
unless embed
  embed = app.new_copy_files_build_phase("Embed Foundation Extensions")
  embed.symbol_dst_subfolder_spec = :plug_ins
end
unless embed.files_references.include?(widget.product_reference)
  bf = embed.add_file_reference(widget.product_reference, true)
  bf.settings = { "ATTRIBUTES" => ["RemoveHeadersOnCopy"] }
end

# Capabilities live in the entitlements file; the script owns these keys (Release builds are re-signed with "production" by Xcode's distribution profile).
ent_path = File.join(root, "ios/App/App/App.entitlements")
ent = Xcodeproj::Plist.read_from_path(ent_path)
ent["aps-environment"] ||= "development" # Push Notifications
ent["com.apple.security.application-groups"] = [group_id] # shared with the widget (WidgetShared.swift)
ent["com.apple.developer.healthkit"] = true # Apple Health, read only (NativeHealthPlugin.swift); no clinical records, so no access list
Xcodeproj::Plist.write_to_path(ent, ent_path)

project.save
puts "App target: #{bundle}, widget: #{widget_bundle}, group: #{group_id}"
