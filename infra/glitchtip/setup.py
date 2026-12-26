# Runs inside GlitchTip (npm run errors:up). Makes what is missing and leaves the rest as it is, so it can run again.
import json
import os

from allauth.account.models import EmailAddress
from apps.alerts.models import ProjectAlert
from apps.organizations_ext.models import Organization
from apps.projects.models import Project, ProjectKey
from apps.teams.models import Team
from apps.users.models import User

email = os.environ["ADMIN_EMAIL"]
user = User.objects.filter(email=email).first()
if not user:
    user = User.objects.create_superuser(email=email, password=os.environ["ADMIN_PASSWORD"])
    EmailAddress.objects.create(user=user, email=email, primary=True, verified=True)
org, _ = Organization.objects.get_or_create(slug="qademy", defaults={"name": "Qademy"})
if not org.users.filter(pk=user.pk).exists():
    org.add_user(user)
team, _ = Team.objects.get_or_create(slug="qademy", organization=org)
team.members.add(org.organization_users.get(user=user))

keys = {}
for name, platform in (("Website", "javascript-nextjs"), ("API", "node-nestjs"), ("Worker", "node"), ("Mobile app", "react-native")):
    project = Project.objects.filter(organization=org, name=name).first()
    if not project:
        project = Project.objects.create(organization=org, name=name, platform=platform)
        # An email to the team for each new problem, at its first report. One problem is told once, however often it comes.
        ProjectAlert.objects.create(project=project, name="New problem", quantity=1, timespan_minutes=5)
    team.projects.add(project)
    key = ProjectKey.objects.filter(project=project, is_active=True).first() or ProjectKey.objects.create(project=project)
    keys[name] = key.get_dsn()
print("DSNS " + json.dumps(keys))
