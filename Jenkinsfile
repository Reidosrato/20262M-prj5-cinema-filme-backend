pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
    }

    environment {
        APP_NAME = 'cinema-filmes'
    }

    stages {

        stage('Checkout GitHub') {
            steps {
                checkout([
                    $class: 'GitSCM',
                    branches: [[name: '*/main']],
                    userRemoteConfigs: [[
                        url: 'https://github.com/Reidosrato/20262M-prj5-cinema-filme-backend.git'
                    ]]
                ])
            }
        }

        stage('Fetch Secrets - Infisical') {
            steps {
                withCredentials([
                    string(
                        credentialsId: 'tokenjoao',
                        variable: 'INFISICAL_TOKEN'
                    )
                ]) {
                        sh '''
                            set +x
                            set -eu
                            umask 077
                            rm -f .env
                        
                            npx -y @infisical/cli export \
                                --env="dev" \
                                --path="/cinema-filme" \
                                --token="$INFISICAL_TOKEN" \
                                > .env
                        
                            test -s .env || { echo "ERRO: .env vazio."; exit 1; }
                        
                            echo "Variáveis carregadas:"
                            cut -d= -f1 .env
                        '''
                }
            }
        }

        stage('Validar Docker Compose') {
            steps {
                sh '''
                    set -eu

                    docker compose config --quiet

                    echo "Docker Compose validado."
                '''
            }
        }

        stage('Construir Imagem Docker') {
            steps {
                sh '''
                    set -eu

                    docker compose build

                    echo "Imagem Docker construída."
                '''
            }
        }

        stage('Deploy Docker') {
            steps {
                sh '''
                    set -eu

                    docker compose down --remove-orphans || true
                    docker rm -f "$APP_NAME" || true

                    docker compose up -d --no-build \
                        --force-recreate

                    echo "Deploy executado."
                '''
            }
        }

        stage('Verificar Container') {
            steps {
                sh '''
                    set -eu

                    echo "Verificando container..."

                    sleep 10

                    RUNNING=$(docker inspect \
                        --format '{{.State.Running}}' \
                        "$APP_NAME")

                    if [ "$RUNNING" != "true" ]; then
                        echo "ERRO: Container não está rodando."

                        docker compose logs --tail=50 \
                            "$APP_NAME" || true

                        exit 1
                    fi

                    echo "Container em execução."
                    docker compose ps

                    docker exec "$APP_NAME" node -e '
                        fetch("http://127.0.0.1:7503/health")
                          .then((response) => {
                            console.log(`API health HTTP ${response.status}`);
                            if (!response.ok) process.exit(1);
                          })
                          .catch((error) => {
                            console.error(error);
                            process.exit(1);
                          });
                    '

                    echo "Versão do Node.js no container:"
                    docker exec "$APP_NAME" node -v
                '''
            }
        }
    }

    post {

        success {
            echo '''
            ====================================
             CINEMA
             DEPLOY EXECUTADO COM SUCESSO
             PORTA: 7512
            ====================================
            '''
        }

        failure {
            echo '''
            ====================================
             CINEMA
             FALHA NA EXECUÇÃO DO PIPELINE
            ====================================
            '''
        }

        // always {
        //     sh '''
        //         set +x
        //         rm -f .env
        //     '''
        // }
    }
}
