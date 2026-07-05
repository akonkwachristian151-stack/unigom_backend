
const express = require("express");
const sql = require("mssql/msnodesqlv8");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + "-" + file.originalname);
    }
});

const upload = multer({ storage: storage });

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads",
    express.static(path.join(__dirname, "uploads"))
);
app.use(
    "/images",
    express.static(
        path.join(__dirname, "images")
    )
);


// =========================
// CONFIG SQL
// =========================
const config = {
    server: "DESKTOP-T8GCTM2\\SQLEXPRESS2014",
    database: "ISIG_DB",
    driver: "msnodesqlv8",
    options: {
        trustedConnection: true,
        trustServerCertificate: true
    }
};


// =========================
// CONNEXION SQL
// =========================
sql.connect(config)
.then(() => {
    console.log("✅ Connecté à SQL Server");
})
.catch(err => {
    console.log("❌ Erreur connexion SQL :", err);
});


// =========================
// TEST API
// =========================
app.get("/", (req, res) => {
    res.send("API ISIG BACKEND OK ✔");
});


// =========================
// INSCRIPTION ÉTUDIANT
// =========================
app.post(
"/signup-etudiant",
upload.single("photo"),
async (req,res)=>{

    try{

        const {
            nom,
            matricule,
            telephone,
            promotion,
            filiere,
            email,
            dateNaissance,
            lieuNaissance
        } = req.body;

        const photo =
        req.file
            ? req.file.filename
            : null;
            console.log("DONNEES REÇUES");
console.log(req.body);
console.log(req.file);

        await sql.query`

        INSERT INTO dbetudiants
        (
            nom,
            matricule,
            telephone,
            promotion,
            filiere,
            email,
            dateNaissance,
            lieuNaissance,
            photo
        )

        VALUES
        (
            ${nom},
            ${matricule},
            ${telephone},
            ${promotion},
            ${filiere},
            ${email},
            ${dateNaissance},
            ${lieuNaissance},
            ${photo}
        )

        `;

        res.json({
            success:true
        });

    }
    catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});

// =========================
// LOGIN
// =========================
app.post("/login", async (req, res) => {

    console.log("LOGIN RECU:", req.body);

    const { matricule, password } = req.body;

    try {

        const result = await sql.query`
            SELECT *
            FROM comptes
            WHERE matricule = ${matricule}
            AND password = ${password}
        `;

        // ❌ si pas de compte
        if (result.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Matricule ou mot de passe incorrect"
            });
        }

        const compte = result.recordset[0];

        const jwt = require("jsonwebtoken");

        const token = jwt.sign(
            {
                matricule: compte.matricule,
                role: compte.role
            },
            "SECRET_ISIG",
            { expiresIn: "2h" }
        );

        // =========================
        // ADMIN
        // =========================
        if (compte.role === "admin") {

            return res.json({
                success: true,
                token: token,   // 🔥 IMPORTANT
                user: {
                    matricule: compte.matricule,
                    nom: "Administrateur",
                    role: "admin"
                }
            });
        }

        // =========================
        // ETUDIANT
        // =========================

        const etudiant = await sql.query`
            SELECT *
            FROM dbetudiants
            WHERE matricule = ${matricule}
        `;

        if (etudiant.recordset.length === 0) {

            return res.json({
                success: false,
                message: "Étudiant introuvable"
            });
        }

        const e = etudiant.recordset[0];

        console.log("UTILISATEUR ENVOYÉ :", {
    nom: e.nom,
    matricule: e.matricule,
    promotion: e.promotion,
    filiere: e.filiere,
    email: e.email,
    dateNaissance: e.dateNaissance,
    lieuNaissance: e.lieuNaissance,
    photo: e.photo,
    role: compte.role
});

        return res.json({

            success: true,
            token: token,   // 🔥 IMPORTANT
            user: {
    nom: e.nom,
    matricule: e.matricule,
    promotion: e.promotion,
    filiere: e.filiere,
    email: e.email,
    dateNaissance: e.dateNaissance,
    lieuNaissance: e.lieuNaissance,
    photo: e.photo,
    role: compte.role
}

        });

    } catch (err) {

        console.log("❌ LOGIN ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Erreur serveur"
        });
    }
});

// =========================
// CREATION COMPTE
// =========================
app.post("/signup", async (req, res) => {

    const { matricule, password } = req.body;

    try {

        const etudiant = await sql.query`
            SELECT * FROM dbetudiants
            WHERE matricule = ${matricule}
        `;

        if (etudiant.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Matricule introuvable"
            });
        }

        const compte = await sql.query`
            SELECT * FROM comptes
            WHERE matricule = ${matricule}
        `;

        if (compte.recordset.length > 0) {
            return res.json({
                success: false,
                message: "Compte déjà créé"
            });
        }

        await sql.query`
            INSERT INTO comptes (matricule, password)
            VALUES (${matricule}, ${password})
        `;

        return res.json({
            success: true,
            nom: etudiant.recordset[0].nom,
            matricule
        });

    } catch (err) {

        console.log("❌ SIGNUP ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Erreur serveur signup"
        });
    }
});


// =========================
// GET ETUDIANT
// =========================
app.get("/etudiant/:matricule", async (req, res) => {

    const matricule = req.params.matricule;

    try {

        const result = await sql.query`
            SELECT * FROM dbetudiants
            WHERE matricule = ${matricule}
        `;

        if (result.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Étudiant introuvable"
            });
        }

        return res.json({
            success: true,
            data: result.recordset[0]
        });

    } catch (err) {

        console.log("❌ ERREUR ETUDIANT:", err);

        return res.status(500).json({
            success: false
        });
    }
});


// =========================
// 🔥 NOUVEAU : ANNEE ACTIVE
// =========================
app.get("/annee-active", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT TOP 1 annee
            FROM annees
            WHERE statut = 'ACTIVE'
            ORDER BY id DESC
        `;

        if (result.recordset.length === 0) {
            return res.json({
                success: false,
                annee: null
            });
        }

        return res.json({
            success: true,
            annee: result.recordset[0].annee
        });

    } catch (err) {
        console.log("❌ ERREUR ANNEE:", err);
        return res.status(500).json({ success: false });
    }
});


// =========================
// 🔥 NOUVEAU : TPS PAR ANNEE
// =========================
app.get("/tps/:matricule/:annee", async (req, res) => {

    const matricule = req.params.matricule;
    const annee = req.params.annee;

    try {

        const result = await sql.query`
            SELECT *
            FROM tps
            WHERE matricule = ${matricule}
            AND annee = ${annee}
        `;

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log("❌ ERREUR TPS:", err);
        return res.status(500).json({ success: false });
    }
});


// =========================
// FUNCTIONS ANNÉE (garde pour admin)
// =========================
function getAnneeAcademique(){
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth() + 1;

    let startYear = month >= 9 ? year : year - 1;
    return startYear + "-" + (startYear + 1);
}
// =========================
// LOGIN ADMIN
// =========================
app.post("/admin-login", async (req, res) => {

    const { username, password } = req.body;

    try{

        const result = await sql.query`
            SELECT *
            FROM admins
            WHERE username = ${username}
            AND password = ${password}
        `;

        if(result.recordset.length === 0){

            return res.json({
                success:false,
                message:"Identifiants incorrects"
            });
        }

        res.json({
            success:true,
            admin: result.recordset[0]
        });

    }catch(err){

        console.log(err);

        res.json({
            success:false
        });
    }
});

// =========================
// START SERVER
// =========================
app.listen(3000, () => {
    console.log("🚀 Serveur lancé sur http://localhost:3000");
});

app.post("/add-publication", async (req, res) => {

    const { type, titre, contenu, promotion, filiere, annee } = req.body;

    try {

        await sql.query`
            INSERT INTO publications
            (type, titre, contenu, promotion, filiere, annee)
            VALUES
            (${type}, ${titre}, ${contenu}, ${promotion}, ${filiere}, ${annee})
        `;

        res.json({ success: true });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});
app.get("/publications/:matricule", async (req, res) => {

    try {

        const etu = await sql.query`
            SELECT promotion, filiere
            FROM dbetudiants
            WHERE matricule = ${req.params.matricule}
        `;

        const e = etu.recordset[0];

        const result = await sql.query`
            SELECT *
            FROM publications
            WHERE promotion = ${e.promotion}
            AND filiere = ${e.filiere}
            ORDER BY date_creation DESC
        `;

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});
app.post("/add-tp", async (req,res)=>{

    const {matricule,titre,cours,promotion,filiere} = req.body;

    await sql.query`
        INSERT INTO tps (matricule,titre,cours,promotion,filiere)
        VALUES (${matricule},${titre},${cours},${promotion},${filiere})
    `;

    res.json({success:true});
});
//===========
//GRILLES
//===========
app.post("/grilles", async (req, res) => {

    try {

        const {
            nom,
            cours,
            credit,
            note,
            session,
            annee
        } = req.body;

        const etudiant = await sql.query`
            SELECT promotion, filiere
            FROM dbetudiants
            WHERE nom = ${nom}
        `;

        if (etudiant.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Étudiant introuvable"
            });
        }

        const promotion = etudiant.recordset[0].promotion;
        const filiere = etudiant.recordset[0].filiere;

        // 🔥 1. VERIFIER SI LE COURS EXISTE DEJA
        const exist = await sql.query`
            SELECT *
            FROM grilles
            WHERE nom = ${nom}
            AND cours = ${cours}
        `;

        if (exist.recordset.length > 0) {

            // 🔥 2. SI EXISTE → UPDATE (pas INSERT)
            await sql.query`
                UPDATE grilles
                SET credit = ${credit},
                    note = ${note},
                    session = ${session},
                    annee = ${annee},
                    publie = 'NON'
                WHERE nom = ${nom}
                AND cours = ${cours}
            `;

            return res.json({
                success: true,
                message: "Cours mis à jour (pas de doublon)"
            });
        }

        // 🔥 3. SINON INSERT NORMAL
        await sql.query`
            INSERT INTO grilles
            (nom, cours, credit, note, session, annee, promotion, filiere, publie)
            VALUES
            (${nom}, ${cours}, ${credit}, ${note}, ${session}, ${annee}, ${promotion}, ${filiere}, 'NON')
        `;

        return res.json({
            success: true,
            message: "Grille enregistrée"
        });

    } catch (err) {
        console.log(err);
        return res.json({ success: false });
    }
});
app.get("/etudiants", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT nom
            FROM dbetudiants
        `;

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log(err);

        res.json({
            success: false
        });
    }
});
app.get("/etudiant/grilles/:nom", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT *
            FROM grilles
            WHERE nom = ${req.params.nom}
            AND publie = 'OUI'
        `;

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        return res.json({ success: false });
    }
});
// =========================
// PUBLIER RESULTATS
// =========================
app.put("/publier/:nom", async (req, res) => {

    const nom = req.params.nom;

    try {

        await sql.query`
            UPDATE grilles
            SET publie = 'OUI'
            WHERE nom = ${nom}
        `;

        res.json({ success: true });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});
//===========
//RESULTAT
app.get("/resultats/:nom", async (req, res) => {

    const nom = req.params.nom;

    try {

        const result = await sql.query`
            SELECT *
            FROM grilles
            WHERE nom = ${nom}
            AND publie = 'OUI'
        `;

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});
//========
//PUBLIER GRILLES
//=========
app.post("/publier-grilles", async (req, res) => {

    const { promotion } = req.body;

    try {

        const result = await sql.query`
            UPDATE grilles
            SET publie = 'OUI'
            FROM grilles g
            JOIN dbetudiants d ON g.nom = d.nom
            WHERE d.promotion = ${promotion}
        `;

        console.log("🔥 PUBLIÉ PROMOTION :", promotion);
        console.log("ROWS MODIFIÉES :", result.rowsAffected);

        return res.json({
            success: true,
            rows: result.rowsAffected
        });

    } catch (err) {
        console.log(err);
        return res.json({ success: false });
    }
});

app.get("/admin/grilles/promotion/:promotion", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT g.*, d.nom, d.promotion, d.filiere
            FROM grilles g
            JOIN dbetudiants d ON g.nom = d.nom
            WHERE d.promotion = ${req.params.promotion}
        `;

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        return res.json({ success: false });
    }
});

app.get("/grilles/promotion/:promotion", async (req, res) => {

    const promotion = req.params.promotion;

    try {

        console.log("🔎 PROMOTION =", promotion);

        const result = await sql.query`
            SELECT 
                g.nom,
                g.cours,
                g.credit,
                g.note,
                g.session,
                g.annee,
                g.publie,
                d.nom,
                d.promotion,
                d.filiere
            FROM grilles g
            INNER JOIN dbetudiants d 
            ON g.nom = d.nom
            WHERE d.promotion = ${promotion}
        `;

        console.log("RESULT ROWS =", result.recordset.length);

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log("❌ ERREUR GRILLES PROMOTION :", err);

        return res.json({
            success: false,
            message: err.message
        });
    }
});

app.get("/grilles/:nom", async (req, res) => {

    try{

        const result = await sql.query`
            SELECT *
            FROM grilles
            WHERE nom = ${req.params.nom}
            AND publie = 'OUI'
        `;

        res.json({
            success:true,
            data:result.recordset
        });

    }catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});
app.post("/evaluations", async (req, res) => {

    const {
        promotion,
        filiere,
        cours,
        titre,
        categorie,
        question,
        deadline,
        heureDeadline,
        noteMax,
        adminMatricule
    } = req.body;

    try {

        await sql.query`
            INSERT INTO evaluations
            (
                promotion,
                filiere,
                cours,
                titre,
                categorie,
                question,
                deadline,
                heureDeadline,
                noteMax,
                adminMatricule,
                publie
            )
            VALUES
            (
                ${promotion},
                ${filiere},
                ${cours},
                ${titre},
                ${categorie},
                ${question},
                ${deadline},
                ${heureDeadline},
                ${noteMax},
                ${adminMatricule},
                'OUI'
            )
        `;

        res.json({
            success: true
        });

    } catch(err){

        console.log(err);

        res.json({
            success: false,
            erreur: err.message
        });

    }

});
app.get("/tps/:matricule", async (req, res) => {

    try {

        const etu = await sql.query`
            SELECT promotion, filiere
            FROM dbetudiants
            WHERE matricule = ${req.params.matricule}
        `;

        if (!etu.recordset || etu.recordset.length === 0) {
            return res.json({
                success: false,
                data: []
            });
        }

        const promotion = etu.recordset[0].promotion;
        const filiere = etu.recordset[0].filiere;

        const result = await sql.query`
           SELECT
    e.id,
    t.nom,
    t.annee,

    e.promotion,
    e.filiere,
    e.cours,
    e.titre,
    e.categorie,
    e.question,
    e.deadline,
    CONVERT(varchar(8), e.heureDeadline, 108) AS heureDeadline,
    e.noteMax,

    t.note,       -- ✅ ICI
    t.fichier,    -- ✅ ICI

    CASE 
        WHEN t.note IS NOT NULL THEN 1
        ELSE 0
    END AS deja_envoye,

    CASE 
        WHEN t.note IS NOT NULL THEN 'NOTÉ'
        WHEN t.fichier IS NOT NULL THEN 'ENVOYÉ'
        ELSE 'EN ATTENTE'
    END AS statut

FROM evaluations e

LEFT JOIN tps t
    ON t.matricule = ${req.params.matricule}
    AND t.cours = e.cours
    AND t.titre = e.titre

            WHERE e.promotion = ${promotion}
            AND e.filiere = ${filiere}
            AND e.publie = 'OUI'

            ORDER BY e.id DESC
        `;

        console.log("TPS RESULT =", result.recordset); // 🔥 DEBUG IMPORTANT

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log("❌ ERREUR TPS:", err);

        return res.json({
            success: false,
            data: []
        });
    }
});
app.get("/soumissions", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT 
    s.id,
    s.matricule,
    s.fichier,
    s.note,
    s.evaluation_id,
    e.cours,
    e.titre
FROM soumissions s
LEFT JOIN evaluations e
    ON s.evaluation_id = e.id
WHERE s.note IS NULL
ORDER BY s.id DESC
        `;

        console.log("📥 SOUMISSIONS =", result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log("❌ SOUMISSIONS ERROR:", err);
        res.json({ success: false });
    }
});


app.post("/corriger-tp", async (req, res) => {

    try {

        const { soumissionId, note } = req.body;

        console.log("DATA REÇUE:", req.body);

        // 1️⃣ récupérer soumission
        const soum = await sql.query`
            SELECT matricule, evaluation_id
            FROM soumissions
            WHERE id = ${soumissionId}
        `;

        if (soum.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Soumission introuvable"
            });
        }

        const matricule = soum.recordset[0].matricule;
        const evaluation_id = soum.recordset[0].evaluation_id;

        // 2️⃣ récupérer cours + titre
        const evalInfo = await sql.query`
            SELECT cours, titre
            FROM evaluations
            WHERE id = ${evaluation_id}
        `;

        const cours = evalInfo.recordset[0].cours;
        const titre = evalInfo.recordset[0].titre;


  // 3️⃣ UPDATE tps
await sql.query`
    UPDATE tps
    SET note = ${note}
    WHERE matricule = ${matricule}
    AND cours = ${cours}
    AND titre = ${titre}
`;
// 4️⃣ Supprimer la soumission après correction
await sql.query`
    DELETE FROM soumissions
    WHERE id = ${soumissionId}
`;

        res.json({ success: true });

    } catch (err) {

        console.log("❌ ERREUR CORRECTION TP:", err);

        res.json({
            success: false,
            message: err.message
        });
    }
});
app.post("/publier-evaluations", async (req, res) => {

    const { promotion } = req.body;

    try {

        await sql.query`
            UPDATE evaluations
            SET publie = 'OUI'
            WHERE promotion = ${promotion}
        `;

        res.json({ success:true });

    } catch(err){

        console.log(err);

        res.json({ success:false });
    }
});

app.get("/evaluations/:matricule", async (req, res) => {

    try {

        const etu = await sql.query`
            SELECT promotion, filiere
            FROM dbetudiants
            WHERE matricule = ${req.params.matricule}
        `;

        // ✅ Vérifier AVANT d'utiliser recordset[0]
        if (!etu.recordset || etu.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Étudiant introuvable",
                data: []
            });
        }

        const promotion = etu.recordset[0].promotion;
        const filiere = etu.recordset[0].filiere;

        const result = await sql.query`
            SELECT
                e.id,
                e.cours,
                e.titre,
                e.categorie,
                e.question,
                e.deadline,
                CONVERT(varchar(8), e.heureDeadline, 108) AS heureDeadline,
                e.noteMax,
               

                CASE
                    WHEN EXISTS (
                        SELECT 1
                        FROM soumissions s
                        WHERE s.evaluation_id = e.id
                        AND s.matricule = ${req.params.matricule}
                    )
                    THEN 1
                    ELSE 0
                END AS deja_envoye

            FROM evaluations e
            WHERE e.promotion = ${promotion}
            AND e.filiere = ${filiere}
            AND e.publie = 'OUI'
        `;

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log("❌ ERREUR EVALUATIONS:", err);

        return res.json({
            success: false,
            data: []
        });

    }

});

app.get("/evaluation-status/:matricule", async (req, res) => {

    const matricule = req.params.matricule;

    try {

        const result = await sql.query`
            SELECT e.*,
            CASE 
                WHEN s.id IS NOT NULL THEN 1 
                ELSE 0 
            END as deja_envoye
            FROM evaluations e
            LEFT JOIN soumissions s 
            ON e.id = s.evaluation_id 
            AND s.matricule = ${matricule}
        `;

        res.json({
            success: true,
            data: result.recordset
        });

    } catch(err){
        console.log(err);
        res.json({ success:false });
    }
});

function getAnneeAcademique(){

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    // début année académique (souvent septembre)
    const startYear = month >= 9 ? year : year - 1;

    return `${startYear}-${startYear + 1}`;
}
app.post("/tp-submit", upload.single("file"), async (req, res) => {

    try {

        const { matricule, tpId } = req.body;
        const fichier = req.file ? req.file.filename : null;

        if (!fichier || !tpId || !matricule) {
            return res.json({
                success: false,
                message: "Données manquantes"
            });
        }

        // ==========================
        // Récupérer les informations de l'évaluation
        // ==========================
        const evalInfo = await sql.query`
            SELECT
                cours,
                titre,
                adminMatricule
            FROM evaluations
            WHERE id = ${tpId}
        `;

        if (evalInfo.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Évaluation introuvable"
            });
        }

        const cours = evalInfo.recordset[0].cours;
        const titre = evalInfo.recordset[0].titre;
        const adminMatricule = evalInfo.recordset[0].adminMatricule;

        // ==========================
        // Vérifier si le TP a déjà été envoyé
        // ==========================
        const check = await sql.query`
            SELECT id
            FROM tps
            WHERE matricule = ${matricule}
            AND cours = ${cours}
            AND titre = ${titre}
        `;

        if (check.recordset.length > 0) {
            return res.json({
                success: false,
                message: "Vous avez déjà envoyé ce TP."
            });
        }

        console.log("📥 SUBMIT TP:", { matricule, tpId, fichier });

        // ==========================
        // Enregistrer la soumission
        // ==========================
        await sql.query`
            INSERT INTO soumissions
            (matricule, evaluation_id, fichier)
            VALUES
            (${matricule}, ${tpId}, ${fichier})
        `;

        // ==========================
        // Récupérer le nom de l'étudiant
        // ==========================
        const etudiantInfo = await sql.query`
            SELECT nom
            FROM dbetudiants
            WHERE matricule = ${matricule}
        `;

        if (etudiantInfo.recordset.length > 0) {

            const nom = etudiantInfo.recordset[0].nom;

            await sql.query`
                INSERT INTO tps
                (
                    matricule,
                    nom,
                    cours,
                    titre,
                    annee,
                    code,
                    adminMatricule
                )
                VALUES
                (
                    ${matricule},
                    ${nom},
                    ${cours},
                    ${titre},
                    '2025-2026',
                    'COPIE ENVOYÉE',
                    ${adminMatricule}
                )
            `;
        }

        res.json({
            success: true,
            message: "TP envoyé avec succès."
        });

    } catch (err) {

        console.log("❌ TP-SUBMIT ERROR:", err);

        res.json({
            success: false,
            message: err.message
        });

    }

});

app.get("/evaluations/id/:id", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT *
            FROM evaluations
            WHERE id = ${req.params.id}
        `;

        res.json({
            success: true,
            data: result.recordset[0]
        });

    } catch(err){

        res.json({
            success:false
        });

    }

});

app.get("/admin/tps/:matricule", async (req,res)=>{
    try {

        const result = await sql.query`
            SELECT 
                t.id,
                t.nom,
                t.cours,
                t.titre,
                t.annee,
                t.note,
                e.deadline,
                e.heureDeadline,
                e.noteMax,
                e.promotion,
                e.filiere,
                e.categorie
              
            FROM tps t
            LEFT JOIN evaluations e
                ON t.cours = e.cours 
                AND t.titre = e.titre
               WHERE
               t.adminMatricule = ${req.params.matricule}
        `;

        return res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log("❌ ADMIN TPS ERROR:", err);

        return res.json({
            success: false,
            data: [],
            message: err.message
        });
    }
});
app.get("/admin/evaluations/:matricule", async (req, res) => {

    try {

        const result = await sql.query`
            SELECT * 
            FROM evaluations
            WHERE adminMatricule = ${req.params.matricule}
            ORDER BY id DESC
        `;

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});

app.post("/cours", async (req, res) => {
    try {
        await sql.connect(config);

        const { promotion, filiere, cours, credit, enseignant } = req.body;

        console.log("👉 INSERT COURS =", req.body);

        await new sql.Request()
            .input("promotion", sql.VarChar, promotion)
            .input("filiere", sql.VarChar, filiere)
            .input("cours", sql.VarChar, cours)
            .input("credit", sql.Int, credit)
            .input("enseignant", sql.VarChar, enseignant)
            .query(`
                INSERT INTO cours (promotion, filiere, cours, credit, enseignant)
                VALUES (@promotion, @filiere, @cours, @credit, @enseignant)
            `);

        console.log("✅ COURS AJOUTÉ AVEC SUCCÈS");

        res.json({ success: true });

    } catch (err) {
        console.log("❌ ERREUR INSERT COURS =", err);
        res.status(500).json({ success: false, error: err.message });
    }
});
app.get("/cours/:promotion/:filiere", async (req, res) => {
    try {

        await sql.connect(config);

        const promotion = req.params.promotion;
        const filiere = req.params.filiere;

        console.log("REQ PARAMS =", req.params);

        const result = await new sql.Request()
            .input("promotion", sql.VarChar, promotion)
            .input("filiere", sql.VarChar, filiere)
            .query(`
                SELECT 
                    promotion,
                    filiere,
                    cours,
                    credit,
                    enseignant
                FROM cours
                WHERE 
                    LTRIM(RTRIM(REPLACE(promotion,'[',''))) = LTRIM(RTRIM(@promotion))
                AND 
                    LTRIM(RTRIM(REPLACE(filiere,']',''))) = LTRIM(RTRIM(@filiere))
            `);

        console.log("📊 RESULT COURS =", result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log("ERREUR =", err);
        res.status(500).json({ success: false });
    }
});
app.post("/horaire", async (req, res) => {
    try {

        await sql.connect(config); // 🔥 IMPORTANT

        const {
            promotion,
            filiere,
            cours,
            credit,
            volume,
            date_debut,
            date_fin,
            salle,
            heure
        } = req.body;

        const check = await new sql.Request()
            .input("cours", sql.VarChar, cours)
            .query(`SELECT * FROM cours WHERE cours = @cours`);

        if (check.recordset.length === 0) {
            return res.json({ success: false, message: "Cours inexistant" });
        }

        await new sql.Request()
            .input("promotion", sql.VarChar, promotion)
            .input("filiere", sql.VarChar, filiere)
            .input("cours", sql.VarChar, cours)
            .input("credit", sql.Int, credit)
            .input("volume", sql.VarChar, volume)
            .input("date_debut", sql.Date, date_debut)
            .input("date_fin", sql.Date, date_fin)
            .input("salle", sql.VarChar, salle)
            .input("heure", sql.VarChar, heure)
            .query(`
                INSERT INTO horaire
                (promotion,filiere,cours, credit, volume, date_debut, date_fin, salle, heure)
                VALUES
                (@promotion,@filiere,@cours, @credit, @volume, @date_debut, @date_fin, @salle, @heure)
            `);

        res.json({ success: true });

    } catch (err) {
        console.log(err);
        res.status(500).json({ success: false });
    }
});
app.get("/horaire", async (req, res) => {

    try {

        await sql.connect(config);

        const { role, promotion, filiere } = req.query;

        let query = `
            SELECT 
                h.id,
                h.promotion,
                h.filiere,
                h.cours,
                c.credit,
                h.volume,
                h.date_debut,
                h.date_fin,
                h.salle,
                h.heure
            FROM horaire h
            LEFT JOIN cours c ON h.cours = c.cours
        `;

        const request = new sql.Request();

        // Si ce n'est pas un admin, on filtre
        if (role !== "admin") {

            query += " WHERE h.promotion = @promotion";
            request.input("promotion", sql.VarChar, promotion);

            if (filiere) {
                query += " AND h.filiere = @filiere";
                request.input("filiere", sql.VarChar, filiere);
            }

        }

        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log(err);
        res.status(500).json({ success: false });
    }

});
app.get("/cours/all", async (req, res) => {
    try {

        await sql.connect(config);

        const result = await new sql.Request().query(`
            SELECT * FROM cours
        `);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        res.status(500).json({ success: false });
    }
});

app.post("/communiques", async (req, res) => {

    try {

        await sql.connect(config);

        const { titre, contenu, statut } = req.body;

        await new sql.Request()
        .input("titre", sql.VarChar, titre)
        .input("contenu", sql.VarChar, contenu)
        .input("statut", sql.VarChar, statut)
        .query(`
            INSERT INTO communiques
            (
                titre,
                contenu,
                statut,
                date_pub
            )
            VALUES
            (
                @titre,
                @contenu,
                @statut,
                GETDATE()
            )
        `);

        console.log("COMMUNIQUÉ :", titre, statut);

        res.json({ success: true });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});

app.get("/communiques", async (req, res) => {

    try {

        await sql.connect(config);

        const result = await new sql.Request()
        .query(`
            SELECT
    id,
    titre,
    contenu,
    statut,
    date_pub
FROM communiques
WHERE LTRIM(RTRIM(LOWER(statut))) = 'publié'
   OR LTRIM(RTRIM(LOWER(statut))) = 'publie'
ORDER BY id DESC
        `);

        console.log("📢 COMMUNIQUÉS =", result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {
        console.log("ERREUR COMMUNIQUES =", err);
        res.status(500).json({ success: false });
    }
});

app.post("/enseignants", async (req, res) => {

    try {

        const { nom, fonction, email, telephone1, telephone2 } = req.body;

        await sql.connect(config);

        await new sql.Request()
        .input("nom", sql.VarChar, nom)
        .input("fonction", sql.VarChar, fonction)
        .input("email", sql.VarChar, email)
        .input("telephone1", sql.VarChar, telephone1)
        .input("telephone2", sql.VarChar, telephone2)
        .query(`
            INSERT INTO contactsEnseignants
            (nom, fonction, email, telephone1, telephone2)
            VALUES
            (@nom, @fonction, @email, @telephone1, @telephone2)
        `);

        res.json({ success: true });

    } catch (err) {
        console.log(err);
        res.json({ success: false });
    }
});

app.get("/enseignants", async (req, res) => {

    try {

        await sql.connect(config);

        const result = await sql.query(`
            SELECT *
            FROM contactsEnseignants
            ORDER BY id DESC
        `);

        console.log("RESULTATS ENSEIGNANTS =", result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log("ERREUR GET ENSEIGNANTS =", err);

        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

app.post("/cps", async (req, res) => {
    console.log("POST CPS REÇU");

    try {

        await sql.connect(config);

        const {
            photo,
            nom,
            promo,
            telephone,
            email,
            designation,
            annee
        } = req.body;

        await new sql.Request()

        .input("photo", sql.VarChar, photo)
        .input("nom", sql.VarChar, nom)
        .input("promo", sql.VarChar, promo)

        .input("telephone", sql.VarChar, telephone || null)

        .input("email", sql.VarChar, email || null)

        .input("designation", sql.VarChar, designation)

        .input("annee", sql.VarChar, annee)

        .query(`
            INSERT INTO contactsCps
            (
                photo,
                nom,
                promo,
                telephone,
                email,
                designation,
                annee
            )
            VALUES
            (
                @photo,
                @nom,
                @promo,
                @telephone,
                @email,
                @designation,
                @annee
            )
        `);

        res.json({
            success: true
        });

    } catch (err) {

        console.log("ERREUR POST CPS =", err);

        res.status(500).json({
            success: false
        });
    }
});

app.get("/cps", async (req, res) => {

    try {

        await sql.connect(config);

        const result =
        await new sql.Request()

        .query(`
            SELECT
                id,
                photo,
                nom,
                promo,
                telephone,
                email,
                designation,
                annee
            FROM contactsCps
            ORDER BY id DESC
        `);

        console.log(
            "CPS =",
            result.recordset
        );

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log(
            "ERREUR GET CPS =",
            err
        );

        res.status(500).json({
            success: false
        });
    }
});

app.post(
"/enregistrer-presence",
async(req,res)=>{

    try{

        const {
            matricule,
            cours
        } = req.body;

        const etudiant =
        await sql.query`

            SELECT *
            FROM dbetudiants
            WHERE matricule = ${matricule}

        `;

        if(
            etudiant.recordset.length === 0
        ){

            return res.json({
                success:false,
                message:"Étudiant introuvable"
            });

        }

        const e =
        etudiant.recordset[0];

        await sql.query`

            INSERT INTO presence
            (
                matricule,
                nom,
                cours,
                promotion,
                filiere,
                datePresence
            )

            VALUES
            (
                ${e.matricule},
                ${e.nom},
                ${cours},
                ${e.promotion},
                ${e.filiere},
                GETDATE()
            )

        `;

        const paiement =
        await sql.query`

            SELECT TOP 1 *
            FROM paiement
            WHERE matricule =
            ${e.matricule}
            ORDER BY id DESC

        `;

       let enOrdre = false;

if(paiement.recordset.length > 0){

    const dernier =
    paiement.recordset[0];

    const aujourdHui =
    new Date();

    if(
        Number(
            dernier.reste
        ) <= 0
    ){

        enOrdre = true;

    }
    else if(

        dernier.derogation === true &&

        dernier.dateFinDerogation &&

        new Date(
            dernier.dateFinDerogation
        ) >= aujourdHui

    ){

        enOrdre = true;

    }

}

        res.json({

            success:true,

            matricule:e.matricule,

            nom:e.nom,

            promotion:e.promotion,

            filiere:e.filiere,

            photo:e.photo,

            enOrdre:enOrdre

        });

    }
    catch(err){

        console.log(
            "ERREUR PRESENCE :",
            err
        );

        res.status(500).json({

            success:false,

            erreur:
            err.message

        });

    }

});

app.get("/presence/semaine", async (req, res) => {

    try {

        const promotion = req.query.promotion || "";
        const filiere = req.query.filiere || "";

        const result = await sql.query`

            SELECT
                p.matricule,
                e.nom,
                e.promotion,
                e.filiere,
                p.datePresence,
                LOWER(DATENAME(WEEKDAY,p.datePresence)) AS jour

            FROM presence p

            INNER JOIN dbetudiants e
            ON p.matricule = e.matricule

            WHERE
            (${promotion} = '' OR e.promotion = ${promotion})

            AND
            (${filiere} = '' OR e.filiere = ${filiere})

            ORDER BY e.nom

        `;

        console.log("🔥 PRESENCE SEMAINE HIT");
        console.log(result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            success: false,
            error: err.message
        });

    }

});
   app.get(
"/presence/:matricule",
async (req,res)=>{

console.log(
    "SCAN :",
    req.params.matricule
);

try{

    const matricule =
    req.params.matricule;

    const etudiant =
    await sql.query`

        SELECT *
        FROM dbetudiants
        WHERE matricule =
        ${matricule}

    `;

    if(
        etudiant.recordset.length === 0
    ){

        return res.json({
            success:false,
            message:"Étudiant introuvable"
        });

    }

    const e =
    etudiant.recordset[0];

    // =========================
    // 1. Vérification paiement
    // =========================

    let enOrdre = false;

    const paiement =
    await sql.query`

        SELECT TOP 1 *
        FROM paiement
        WHERE matricule = ${e.matricule}
        ORDER BY id DESC

    `;

    if(paiement.recordset.length > 0){

        const dernier =
        paiement.recordset[0];

        if(
            Number(dernier.reste) <= 0
        ){
            enOrdre = true;
        }

    }

    // =========================
    // 2. Vérification dérogation
    // =========================

    if(!enOrdre){

        const derogation =
        await sql.query`

            SELECT TOP 1 *
            FROM derogation
            WHERE matricule = ${e.matricule}
            ORDER BY id DESC

        `;

        if(derogation.recordset.length > 0){

            const d =
            derogation.recordset[0];

            if(
                d.dateFin &&
                new Date(d.dateFin) >= new Date()
            ){
                enOrdre = true;
            }

        }

    }

    // =========================
    // 3. Vérifier présence du jour
    // =========================

    const presenceExiste =
    await sql.query`

        SELECT TOP 1 *
        FROM presence
        WHERE matricule = ${e.matricule}
        ORDER BY datePresence DESC

    `;

    let dejaPresent = false;

    if(presenceExiste.recordset.length > 0){

        const dernierePresence =
        new Date(presenceExiste.recordset[0].datePresence);

        const aujourdHui =
        new Date();

        if(
            dernierePresence.toDateString()
            ===
            aujourdHui.toDateString()
        ){
            dejaPresent = true;
        }

    }

    // =========================
    // 4. INSERT seulement 1 fois/jour
    // =========================

    if(!dejaPresent){

        await sql.query`

            INSERT INTO presence
            (
                matricule,
                nom,
                promotion,
                filiere,
                datePresence
            )
            VALUES
            (
                ${e.matricule},
                ${e.nom},
                ${e.promotion},
                ${e.filiere},
                GETDATE()
            )

        `;

    }

    // =========================
    // 5. Réponse finale
    // =========================

    res.json({

        success:true,
        etudiant:e,
        enOrdre:enOrdre

    });

}
catch(err){

    console.log(
        "ERREUR PRESENCE :",
        err
    );

    res.status(500).json({

        success:false,
        erreur:err.message

    });

}

});

app.get("/paiement/:matricule", async (req, res) => {

    const matricule = req.params.matricule;

    try {

        const historique = await sql.query`

            SELECT
                datePaiement,
                montant,
                reference
            FROM paiement
            WHERE matricule = ${matricule}
            ORDER BY datePaiement DESC

        `;

        const total = 500;

        let paye = 0;

        historique.recordset.forEach(p => {

            paye += Number(p.montant);

        });

        const reste = total - paye;

        res.json({

            success: true,

            total: total,

            paye: paye,

            reste: reste,

            historique: historique.recordset

        });

    } catch (err) {

        console.log(err);

        res.json({

            success: false

        });

    }

});

// =========================
// MONTANTS PAR FILIERE
// =========================

function obtenirMontantTotal(promotion, filiere){

    if(promotion === "LIC1" && filiere === "LIAGE"){
        return 450;
    }

    if(promotion === "LIC2" && filiere === "LIAGE"){
        return 500;
    }

    if(promotion === "LIC3" && filiere === "LIAGE"){
        return 550;
    }

    if(promotion === "LIC1" && filiere === "LSI"){
        return 400;
    }

    if(promotion === "LIC2" && filiere === "LSI"){
        return 450;
    }

    if(promotion === "LIC3" && filiere === "LSI"){
        return 500;
    }
     if(promotion === "LIC1" && filiere === "LIA"){
        return 450;
    }

    if(promotion === "LIC2" && filiere === "LIA"){
        return 500;
    }

    if(promotion === "LIC3" && filiere === "LIA"){
        return 550;
    }
     if(promotion === "LIC1" && filiere === "LGL"){
        return 450;
    }

    if(promotion === "LIC2" && filiere === "LGL"){
        return 500;
    }

    if(promotion === "LIC3" && filiere === "LGL"){
        return 550;
    }
     if(promotion === "LIC1" && filiere === "LSP"){
        return 450;
    }

    if(promotion === "LIC2" && filiere === "LSP"){
        return 500;
    }

    if(promotion === "LIC3" && filiere === "LSP"){
        return 550;
    }

     if(promotion === "M1" && filiere === "MIAGE"){
        return 450;
    }

    if(promotion === "M1" && filiere === "MSI"){
        return 500;
    }

    if(promotion === "M1" && filiere === "MIA"){
        return 550;
    }

    if(promotion === "M1" && filiere === "MGL"){
        return 400;
    }

    if(promotion === "M1" && filiere === "MSP"){
        return 450;
    }

    if(promotion === "M2" && filiere === "MIAGE"){
        return 500;
    }
    if(promotion === "M2" && filiere === "MSI"){
        return 500;
    }

    if(promotion === "M2" && filiere === "MIA"){
        return 550;
    }

    if(promotion === "M2" && filiere === "MGL"){
        return 400;
    }

    if(promotion === "M2" && filiere === "MSP"){
        return 450;
    }

    return 0;
}

// =========================
// ENREGISTRER PAIEMENT
// =========================

app.post("/enregistrer-paiement", async (req, res) => {

    try {

        const {
            matricule,
            montantPaye
        } = req.body;

        const etudiant = await sql.query`

            SELECT
                nom,
                promotion,
                filiere
            FROM dbetudiants
            WHERE matricule = ${matricule}

        `;

        if(etudiant.recordset.length === 0){

            return res.json({
                success:false,
                message:"Étudiant introuvable"
            });

        }

        const e = etudiant.recordset[0];

        // Recherche du dernier paiement

        const dernierPaiement = await sql.query`

            SELECT TOP 1 *
            FROM paiement
            WHERE matricule = ${matricule}
            ORDER BY id DESC

        `;

        let montantReference;
        let montantTotal;

        // Si l'étudiant a déjà payé

        if(dernierPaiement.recordset.length > 0){

            montantReference =
            Number(
                dernierPaiement.recordset[0].reste
            );

            montantTotal =
            Number(
                dernierPaiement.recordset[0].montantTotal
            );

        }
        else{

            montantTotal =
            obtenirMontantTotal(
                e.promotion,
                e.filiere
            );

            montantReference =
            montantTotal;

        }

        const nouveauReste =
        montantReference -
        Number(montantPaye);
        let dateFinDerogation = null;

if(req.body.derogation){

    const date =
    new Date();

    const nbJours =
    5; // ou 2, 3, 4, 5

    date.setDate(
        date.getDate() + nbJours
    );

    dateFinDerogation = date;
}

        await sql.query`

            INSERT INTO paiement
            (
                matricule,
                nom,
                promotion,
                filiere,
                montantTotal,
                montantPaye,
                reste,
                datePaiement
               
            )

            VALUES
            (
                ${matricule},
                ${e.nom},
                ${e.promotion},
                ${e.filiere},
                ${montantTotal},
                ${montantPaye},
                ${nouveauReste},
                GETDATE()
            )

        `;

        res.json({
            success:true,
            montantTotal,
            reste:nouveauReste
        });

    }
    catch(err){

    console.log(
        "ERREUR ENREGISTRER-PAIEMENT :",
        err
    );

    res.status(500).json({
        success:false,
        erreur: err.message
    });

}

});

app.get(
"/recherche-etudiant/:motCle",
async(req,res)=>{

    const motCle =
    "%" +
    req.params.motCle +
    "%";

    const etudiant = await sql.query`

        SELECT TOP 1 *
        FROM dbetudiants
        WHERE nom LIKE ${motCle}
        OR matricule LIKE ${motCle}

    `;

    if(etudiant.recordset.length === 0){

        return res.json([]);

    }

    const e =
    etudiant.recordset[0];

    const paiement =
    await sql.query`

        SELECT TOP 1 *
        FROM paiement
        WHERE matricule = ${e.matricule}
        ORDER BY id DESC

    `;

    let reste;

    if(paiement.recordset.length > 0){

        reste =
        Number(
            paiement.recordset[0].reste
        );

    }
    else{

        reste =
        obtenirMontantTotal(
            e.promotion,
            e.filiere
        );

    }

    const derogation =
    await sql.query`

        SELECT TOP 1 *
        FROM derogation
        WHERE matricule = ${e.matricule}
        AND dateFin >= GETDATE()
        ORDER BY id DESC

    `;

    let derogationValide =
    false;

    if(
        derogation.recordset.length > 0
    ){

        derogationValide =
        true;

    }

    console.log(
        "RESTE ENVOYE :",
        reste
    );

    res.json([{

        matricule:
        e.matricule,

        nom:
        e.nom,

        promotion:
        e.promotion,

        filiere:
        e.filiere,

        photo:
        e.photo,

        reste:
        reste,

        paiementValide:
        reste <= 0,

        derogationValide:
        derogationValide

    }]);

});

app.post("/enregistrer-derogation", async (req, res) => {

    try {

        const {
            matricule,
            nbJours,
            accordePar
        } = req.body;

        const dateFin =
        new Date();

        dateFin.setDate(
            dateFin.getDate() +
            Number(nbJours)
        );

        await sql.query`

            INSERT INTO derogation
            (
                matricule,
                dateFin,
                nbJours,
                accordePar
            )

            VALUES
            (
                ${matricule},
                ${dateFin},
                ${nbJours},
                ${accordePar}
            )

        `;

        res.json({
            success:true
        });

    }
    catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});

app.post(
"/derogation-generale",
async(req,res)=>{

    try{

        const jours =
Number(req.body.jours);

        const etudiants =
        await sql.query`

            SELECT matricule
            FROM dbetudiants

        `;

        for(
            const e of
            etudiants.recordset
        ){

            await sql.query`

                INSERT INTO derogation
                (
                    matricule,
                    dateDebut,
                    dateFin,
                    nbJours
                )

                VALUES
                (
                    ${e.matricule},
                    GETDATE(),
                    DATEADD(
                        DAY,
                        ${jours},
                        GETDATE()
                    ),
                    ${jours}
                )

            `;

        }

       res.json({
    success:true,
    nombreEtudiants:
    etudiants.recordset.length
});

    }
    catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});

app.get(
"/liste-paiements-jour",
async(req,res)=>{

    const result =
    await sql.query`

        SELECT *
        FROM paiement
        WHERE CAST(datePaiement AS DATE)
        = CAST(GETDATE() AS DATE)
        ORDER BY datePaiement DESC

    `;

    res.json(
        result.recordset
    );

});
app.get(
"/liste-presences",
async(req,res)=>{

    const promotion =
    req.query.promotion || "";

    const filiere =
    req.query.filiere || "";

    let requete = `

        SELECT *
        FROM presence

       WHERE
datePresence >= CAST(GETDATE() AS DATE)
AND
datePresence < DATEADD(DAY,1,CAST(GETDATE() AS DATE))
    `;

    if(promotion){

        requete +=
        ` AND promotion='${promotion}'`;

    }

    if(filiere){

        requete +=
        ` AND filiere='${filiere}'`;

    }

    requete +=
    ` ORDER BY nom`;

    const result =
    await sql.query(requete);

    res.json(
        result.recordset
    );

});

app.get("/filtres", async(req,res)=>{

    const promotions = await sql.query`

        SELECT DISTINCT promotion
        FROM dbetudiants

    `;

    const filieres = await sql.query`

        SELECT DISTINCT filiere
        FROM dbetudiants

    `;

    res.json({

        promotions: promotions.recordset,
        filieres: filieres.recordset

    });

});

app.get("/etudiant", async (req,res)=>{

    const nom = req.query.nom;

    const result = await sql.query`

        SELECT TOP 1 *
        FROM dbetudiants
        WHERE nom LIKE ${'%' + nom + '%'}

    `;

    if(result.recordset.length === 0){

        return res.json({
            success:false
        });

    }

    res.json({
        success:true,
        etudiant:result.recordset[0]
    });

});
app.post("/check-cours", async (req, res) => {
    try {

        await sql.connect(config);

        const { cours } = req.body;

        const result = await new sql.Request()
            .input("cours", sql.VarChar, cours)
            .query(`
                SELECT * 
                FROM cours 
                WHERE cours = @cours
            `);

        if (result.recordset.length > 0) {
            res.json({ exists: true });
        } else {
            res.json({ exists: false });
        }

    } catch (err) {
        console.log("ERROR check-cours:", err);
        res.status(500).json({ exists: false });
    }
});

app.get("/cours/recherche/:cours", async (req, res) => {

    try {

        await sql.connect(config);

        const cours = req.params.cours;

        console.log("🔍 RECHERCHE COURS =", cours);

        const result = await new sql.Request()
            .input("cours", sql.VarChar, cours)
            .query(`
                SELECT *
                FROM cours
                WHERE cours LIKE '%' + @cours + '%'
            `);

        console.log("📊 RESULT COURS =", result.recordset);

        res.json({
            success: true,
            data: result.recordset
        });

    } catch (err) {

        console.log("ERREUR =", err);

        res.status(500).json({ success: false });

    }

});

app.put("/etudiant/password/:matricule", async (req, res) => {

    try {

        await sql.connect(config);

        const { matricule } = req.params;
        const { ancienPassword, nouveauPassword } = req.body;

        // Vérifier l'ancien mot de passe
        const check = await new sql.Request()
            .input("matricule", sql.VarChar, matricule)
            .input("password", sql.VarChar, ancienPassword)
            .query(`
                SELECT *
                FROM comptes
                WHERE matricule = @matricule
                AND password = @password
            `);

        if (check.recordset.length === 0) {
            return res.json({
                success: false,
                message: "Ancien mot de passe incorrect"
            });
        }

        // Modifier le mot de passe
        await new sql.Request()
            .input("matricule", sql.VarChar, matricule)
            .input("nouveauPassword", sql.VarChar, nouveauPassword)
            .query(`
                UPDATE comptes
                SET password = @nouveauPassword
                WHERE matricule = @matricule
            `);

        res.json({
            success: true,
            message: "Mot de passe modifié avec succès"
        });

    } catch (err) {

        console.log(err);

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

});

app.post("/grilles/recherche", async (req,res)=>{

    const {promotion,filiere}=req.body;

    try{

        const result = await sql.query`

            SELECT g.*

            FROM grilles g

            INNER JOIN dbetudiants d

            ON g.nom = d.nom

            WHERE d.promotion = ${promotion}
            AND d.filiere = ${filiere}

            ORDER BY g.nom,g.cours

        `;

        res.json({
            success:true,
            data:result.recordset
        });

    }catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});

app.get("/cours/:nom", async (req, res) => {

    try{

        const result = await sql.query`
            SELECT credit
            FROM cours
            WHERE cours = ${req.params.nom}
        `;

        if(result.recordset.length === 0){

            return res.json({
                success:false
            });

        }

        res.json({
            success:true,
            credit: result.recordset[0].credit
        });

    }catch(err){

        console.log(err);

        res.json({
            success:false
        });

    }

});