# TimeLAB user guide: coordinators

_Written by Rayane EL HADI from the screenshots Fouad ZAHOUANI took (PR #18). For a filière coordinator who opens TimeLAB for the first time._

## 1. What a coordinator can do

You manage **your filière only**: its classes and groups, what is taught to them, and their weekly timetable. You build the week in a draft; nothing changes for students until the administration approves your changes and the new version is published.

![The Structure page of a coordinator, with the menu on the left](../acceptance/screenshots/fouad/coordinator-structure-laptop.jpg)

## 2. Setting up your filière (Structure)

Open **Structure**. Its tabs hold everything the timetable is built from:

- **Filières et classes**: your filière, its years, its classes, and each class's groups (the whole class, its TD groups, and the TP groups inside each TD).
- **Modules et affectations**: for the chosen class, the modules and their elements, the CM / TD / TP hours of each element, and which professor teaches which group.
- **Enseignants**, **Salles**, **Sessions**: the professors, the rooms and the autumn / spring sessions, shared by the whole school.

Example, add a TP group: in **Filières et classes**, find the class, click **Ajouter un groupe** in its tile, give the code (for example TP5), its type, the TD group it belongs to and the number of students, then save.

![A class with its TD and TP groups](../acceptance/screenshots/fouad/coordinator-structure-laptop.jpg)

## 3. Importing from CSV (Import CSV)

To enter a lot at once, open **Import CSV**:

1. In **1. Choisissez un modèle**, pick a template, in order: Classes, Groupes, Modules, Volumes horaires, Salles, Professeurs, Affectations. Download it in French or English (**CSV FR** / **CSV EN**).
2. Fill it in a spreadsheet and save it as CSV.
3. In **2. Déposez votre fichier**, choose the file and click **Vérifier le fichier**.
4. Read the report. If a row is wrong, the report names the row and the column and says « rien n'a été importé ». Fix the file and check it again.
5. When it says the lines are ready, click **Importer**.

Nothing is saved until you click **Importer**, and a file is imported entirely or not at all. Re-importing a file only applies what changed.

![The seven CSV templates](../acceptance/screenshots/fouad/coordinator-import-laptop.jpg)

## 4. Building the week (Construire)

Use a **laptop** for this: the week does not fit on a phone.

1. Open **Construire** and choose the class in **Classe**. **Afficher** lets you see one group at a time.
2. Click the **+** in an empty cell. The **Nouveau cours** window opens.
3. Choose the **Élément de module**, the **Type** (CM, TD or TP), the **Groupe**, the **Enseignant** and the **Salle** (or tick **Distanciel (en ligne)**), then click **Placer**.
4. To move or change a session, click it, change it and click **Appliquer**. To remove it, click **Retirer**.

Every change is saved in your draft; the top of the page counts them (« 2 modifications »).

On the right, keep an eye on two panels:

- **Vérification des règles** lists errors in red, for example **H2**: a professor, group or room is in two places at the same time. Click **Voir** to see the session, then move it. You cannot submit while there is an error.
- **Volumes horaires · semestre** shows, for each element and type, the hours placed against the hours planned (for example 24,5 / 24,5 h). A bar that is not full means sessions are still missing: this panel does not count as an error, so check it yourself.

![The builder: the week, the rule check and the hour budgets](../acceptance/screenshots/fouad/coordinator-builder-laptop.jpg)

## 5. Submitting for approval

1. Click **Soumettre pour validation**, add a comment for the approvers if useful, then **Soumettre**.
2. Follow the request in **Approbations** (tab **Toutes ouvertes**, then **Décidées**). Its status shows « En attente d'approbation », then « Approuvée », then « Publiée ».
3. If an approver answers « Modifications demandées », read their comment, fix the draft in **Construire** and submit again.
4. Once it is « Publiée », students and professors see the new version in **Mon emploi du temps**, marked with its version number and date.

![Approbations: requests waiting, open and decided](../acceptance/screenshots/fouad/coordinator-requests-laptop.jpg)

## 6. Good habits

- Fill **Modules et affectations** first: the builder only offers what is assigned to the class.
- Fix every red rule and fill every hour bar before submitting.
- Build on a laptop; check the result in **Mon emploi du temps** on a phone, as students will see it.
- Write a short comment when you submit: approvers decide faster when they know why the week changed.
