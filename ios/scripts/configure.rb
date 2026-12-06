#!/usr/bin/env ruby
# Edits ios/App/App.xcodeproj from any OS (the xcodeproj gem is plain Ruby: `gem install xcodeproj`). Safe to re-run.
# Reads the bundle id from src/lib/ios-app.ts (the one place), wires the entitlements and privacy manifest, and is where a
# widget extension or another capability is added later (see docs/native-app-plan.md "Adding targets without a Mac").
require "xcodeproj"

root = File.expand_path("../..", __dir__)
ids = File.read(File.join(root, "src/lib/ios-app.ts"))
bundle = ids[/IOS_BUNDLE_ID\s*=\s*"([^"]+)"/, 1] or abort "IOS_BUNDLE_ID not found"

project = Xcodeproj::Project.open(File.join(root, "ios/App/App.xcodeproj"))
app = project.targets.find { |t| t.name == "App" } or abort "target App not found"
group = project.main_group["App"] or abort "group App not found"

app.build_configurations.each do |c|
  c.build_settings["PRODUCT_BUNDLE_IDENTIFIER"] = bundle
  c.build_settings["CODE_SIGN_ENTITLEMENTS"] = "App/App.entitlements"
  c.build_settings["TARGETED_DEVICE_FAMILY"] = "1" # iPhone only for now
  c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "17.4" # the sign-in sheet's https return (ASWebAuthenticationSession .https) needs 17.4
end
project.build_configurations.each { |c| c.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] = "17.4" }

ent = group.files.find { |f| f.path == "App.entitlements" } || group.new_file("App.entitlements")
priv = group.files.find { |f| f.path == "PrivacyInfo.xcprivacy" } || group.new_file("PrivacyInfo.xcprivacy")
app.resources_build_phase.add_file_reference(priv, true) unless app.resources_build_phase.files_references.include?(priv)

%w[NativeAuthPlugin.swift NativePushPlugin.swift NativeHealthPlugin.swift MainViewController.swift].each do |name|
  ref = group.files.find { |f| f.path == name } || group.new_file(name)
  app.source_build_phase.add_file_reference(ref, true) unless app.source_build_phase.files_references.include?(ref)
end

# Capabilities live in the entitlements file; the script owns these keys (Release builds are re-signed with "production" by Xcode's distribution profile).
ent_path = File.join(root, "ios/App/App/App.entitlements")
ent = Xcodeproj::Plist.read_from_path(ent_path)
ent["aps-environment"] ||= "development" # Push Notifications
ent["com.apple.developer.healthkit"] = true # Apple Health, read only (NativeHealthPlugin.swift); no clinical records, so no access list
Xcodeproj::Plist.write_to_path(ent, ent_path)

project.save
puts "App target: #{bundle}"
